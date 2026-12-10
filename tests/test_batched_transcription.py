import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

import numpy as np

from backend.runtime.transcription import transcribe_segments


class BatchedTranscriptionTests(unittest.TestCase):
    def setUp(self):
        self.segment = SimpleNamespace(
            text=" Example", start=1.0, end=2.0,
            words=[SimpleNamespace(word=" Example", start=1.1, end=1.8)],
        )
        self.model = Mock()
        self.model.feature_extractor.sampling_rate = 16000
        self.model.feature_extractor.chunk_length = 30
        self.model.transcribe.return_value = (iter([self.segment]), None)
        self.audio = np.zeros(16000, dtype=np.float32)
        self.decode_audio = self.enterContext(patch("faster_whisper.audio.decode_audio", return_value=self.audio))

    def test_default_preserves_standard_options_and_shape(self):
        self.assertEqual(list(transcribe_segments(self.model, "faster-whisper", "clip.wav")), [{
            "text": " Example", "start": 1.0, "end": 2.0,
            "words": [{"word": " Example", "start": 1.1, "end": 1.8}],
        }])
        self.model.transcribe.assert_called_once_with(
            "clip.wav", language="en", word_timestamps=True, vad_filter=False,
            condition_on_previous_text=True, hallucination_silence_threshold=2.0,
        )

    def test_batch_modes_share_shape_but_not_unsupported_options(self):
        for size in (1, 2, 4):
            with self.subTest(size=size), patch("faster_whisper.BatchedInferencePipeline") as pipeline:
                pipeline.return_value.transcribe.return_value = (iter([self.segment]), None)
                result = list(transcribe_segments(
                    self.model, "faster-whisper", "clip.wav", experimental_batch_size=size,
                ))
                pipeline.assert_called_once_with(model=self.model)
                pipeline.return_value.transcribe.assert_called_once()
                self.assertIs(pipeline.return_value.transcribe.call_args.args[0], self.audio)
                self.assertEqual(pipeline.return_value.transcribe.call_args.kwargs, {
                    "language": "en", "word_timestamps": True, "vad_filter": False, "batch_size": size,
                    "clip_timestamps": [{"start": 0.0, "end": 1.0}],
                })
                self.assertEqual(result[0]["words"][0]["start"], 1.1)
                self.model.transcribe.assert_not_called()

    def test_batch_submits_every_sample_including_music_and_the_final_partial_chunk(self):
        audio = np.zeros(139 * 16000 + 77, dtype=np.float32)
        self.decode_audio.return_value = audio
        with patch("faster_whisper.BatchedInferencePipeline") as pipeline:
            pipeline.return_value.transcribe.return_value = (iter([self.segment]), None)
            list(transcribe_segments(self.model, "faster-whisper", "song.mp3", experimental_batch_size=4))

        args, options = pipeline.return_value.transcribe.call_args
        self.assertIs(args[0], audio)
        self.assertFalse(options["vad_filter"])
        clips = options["clip_timestamps"]
        self.assertEqual(len(clips), 5)
        self.assertEqual(clips[0]["start"], 0)
        self.assertEqual(clips[-1]["end"], len(audio) / 16000)
        samples = [(round(clip["start"] * 16000), round(clip["end"] * 16000)) for clip in clips]
        self.assertTrue(all(0 < end - start <= 30 * 16000 for start, end in samples))
        self.assertTrue(all(left[1] == right[0] for left, right in zip(samples, samples[1:])))
        self.assertEqual(sum(end - start for start, end in samples), len(audio))

    def test_empty_decoded_audio_never_starts_a_batch_or_reports_completion(self):
        self.decode_audio.return_value = np.zeros(0, dtype=np.float32)
        prepared = Mock()
        with patch("faster_whisper.BatchedInferencePipeline") as pipeline:
            with self.assertRaisesRegex(RuntimeError, "empty audio"):
                list(transcribe_segments(
                    self.model, "faster-whisper", "empty.mp3", experimental_batch_size=4,
                    on_prepared=prepared,
                ))
        pipeline.assert_not_called()
        prepared.assert_not_called()

    def test_batch_progress_combines_completed_speech_and_elapsed_time(self):
        progress = []
        events = []
        segment = self.segment

        def prepare(pipeline, _path, **_options):
            events.append("preparing")
            def segments():
                pipeline.forward(None, None, [{"duration": 30.0}] * 4, None)
                yield segment
                # Even a batch without recognized words contributes to completion.
                pipeline.forward(None, None, [{"duration": 30.0}], None)
            return segments(), SimpleNamespace(duration_after_vad=150.0)

        def report(value):
            events.append("progress")
            progress.append(value)

        with (
            patch("faster_whisper.BatchedInferencePipeline.transcribe", prepare),
            patch("faster_whisper.BatchedInferencePipeline.forward", return_value=[]),
            patch("backend.runtime.transcription.time.perf_counter", side_effect=[100.0, 140.0, 160.0]),
        ):
            result = list(transcribe_segments(
                self.model, "faster-whisper", "clip.wav", experimental_batch_size=4,
                on_prepared=lambda: events.append("prepared"), on_progress=report,
            ))

        self.assertEqual(events, ["preparing", "prepared", "progress", "progress", "progress"])
        self.assertEqual(len(result), 1)
        self.assertIsNone(progress[0].speed)
        self.assertIsNone(progress[0].eta_seconds)
        self.assertEqual(progress[1].percent, 80.0)
        self.assertEqual(progress[1].speed, 3.0)
        self.assertEqual(progress[1].eta_seconds, 10.0)
        self.assertEqual(progress[2].percent, 99.0)
        self.assertEqual(progress[2].speed, 2.5)
        self.assertEqual(progress[2].eta_seconds, 0.0)

    def test_no_speech_has_no_invented_estimate(self):
        progress = []
        with patch(
            "faster_whisper.BatchedInferencePipeline.transcribe",
            return_value=(iter([]), SimpleNamespace(duration_after_vad=0.0)),
        ):
            self.assertEqual(list(transcribe_segments(
                self.model, "faster-whisper", "clip.wav", experimental_batch_size=4,
                on_progress=progress.append,
            )), [])
        self.assertEqual(len(progress), 1)
        self.assertIsNone(progress[0].percent)
        self.assertIsNone(progress[0].speed)
        self.assertIsNone(progress[0].eta_seconds)

    def test_invalid_batch_sizes_never_start_inference(self):
        for size in (0, -1, 8, True, 1.5, "2"):
            with self.subTest(size=size), self.assertRaisesRegex(ValueError, "batch size"):
                list(transcribe_segments(self.model, "faster-whisper", "clip.wav", experimental_batch_size=size))
        self.model.transcribe.assert_not_called()

    def test_version_mismatch_is_explicit(self):
        with patch("importlib.metadata.version", return_value="1.3.0"):
            with self.assertRaisesRegex(RuntimeError, "requires faster-whisper 1.2.1"):
                list(transcribe_segments(self.model, "faster-whisper", "clip.wav", experimental_batch_size=1))
        self.model.transcribe.assert_not_called()

    def test_missing_word_timestamps_remain_empty(self):
        self.segment.words = None
        result = list(transcribe_segments(self.model, "faster-whisper", "clip.wav"))
        self.assertEqual(result[0]["words"], [])

    def test_prepared_callback_runs_after_audio_preparation_before_first_segment(self):
        events = []
        def prepare(*_args, **_kwargs):
            events.append("preparing")
            def segments():
                events.append("inference")
                yield self.segment
            return segments(), None
        self.model.transcribe.side_effect = prepare
        result = list(transcribe_segments(
            self.model, "faster-whisper", "clip.wav",
            on_prepared=lambda: events.append("prepared"),
        ))
        self.assertEqual(events, ["preparing", "prepared", "inference"])
        self.assertEqual(result[0]["text"], " Example")

    def test_pre_cancelled_does_not_start(self):
        check = Mock(side_effect=InterruptedError("Cancelled"))
        with self.assertRaises(InterruptedError):
            list(transcribe_segments(self.model, "faster-whisper", "clip.wav", check_cancelled=check))
        self.model.transcribe.assert_not_called()

    def test_cancel_during_decode_closes_iterator_before_yield(self):
        closed = []
        cancelled = False

        def segments():
            nonlocal cancelled
            try:
                cancelled = True
                yield self.segment
            finally:
                closed.append(True)

        def check():
            if cancelled:
                raise InterruptedError("Cancelled")

        self.model.transcribe.return_value = (segments(), None)
        with self.assertRaises(InterruptedError):
            list(transcribe_segments(self.model, "faster-whisper", "clip.wav", check_cancelled=check))
        self.assertEqual(closed, [True])

    def test_inference_failure_is_not_retried_or_changed_to_standard(self):
        with patch("faster_whisper.BatchedInferencePipeline") as pipeline:
            pipeline.return_value.transcribe.side_effect = RuntimeError("out of memory")
            with self.assertRaisesRegex(RuntimeError, "out of memory"):
                list(transcribe_segments(self.model, "faster-whisper", "clip.wav", experimental_batch_size=4))
            pipeline.return_value.transcribe.assert_called_once()
            self.model.transcribe.assert_not_called()

    def test_lazy_batch_failure_closes_stream_without_retry(self):
        closed = []

        def segments():
            try:
                yield self.segment
                raise RuntimeError("decoder failed")
            finally:
                closed.append(True)

        with patch("faster_whisper.BatchedInferencePipeline") as pipeline:
            pipeline.return_value.transcribe.return_value = (segments(), None)
            output = transcribe_segments(
                self.model, "faster-whisper", "clip.wav", experimental_batch_size=2,
            )
            self.assertEqual(next(output)["text"], self.segment.text)
            with self.assertRaisesRegex(RuntimeError, "decoder failed"):
                next(output)
            self.assertEqual(closed, [True])
            self.model.transcribe.assert_not_called()

    def test_early_consumer_close_releases_batch_stream(self):
        closed = []

        def segments():
            try:
                yield self.segment
                yield self.segment
            finally:
                closed.append(True)

        with patch("faster_whisper.BatchedInferencePipeline") as pipeline:
            pipeline.return_value.transcribe.return_value = (segments(), None)
            output = iter(transcribe_segments(
                self.model, "faster-whisper", "clip.wav", experimental_batch_size=1,
            ))
            next(output)
            output.close()
            self.assertEqual(closed, [True])


if __name__ == "__main__":
    unittest.main()
