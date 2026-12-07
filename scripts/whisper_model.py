"""
Speech to text of the Genie Pitch for workspaces without Gemini: Whisper (MIT) on CTranslate2 (faster-whisper),
CPU only, served by the missoes-stt endpoint. Logged by registrar_whisper.py as a model from code.

Input rows: audio (WAV 16 kHz mono, base64), language, prompt. Output rows: text, seconds.
The audio is decoded in memory and never written anywhere.
"""

import base64
import io
import os

import mlflow
import pandas as pd


def cpu_share() -> int:
    """CPUs this container may use: the cgroup quota when there is one, else the CPUs it may run on."""
    try:
        quota, period = open("/sys/fs/cgroup/cpu.max").read().split()[:2]
        if quota != "max":
            return max(1, min(8, int(float(quota) / float(period))))
    except (OSError, ValueError):
        pass
    try:
        return max(1, min(8, len(os.sched_getaffinity(0))))
    except AttributeError:
        return max(1, min(8, os.cpu_count() or 2))


class WhisperSTT(mlflow.pyfunc.PythonModel):
    def load_context(self, context):
        from faster_whisper import WhisperModel

        threads = cpu_share()
        print(f"missoes-stt: {threads} threads (os.cpu_count {os.cpu_count()})", flush=True)
        # int8 on CPU: same quality as float32 for speech, about half the time.
        self.model = WhisperModel(context.artifacts["model"], device="cpu", compute_type="int8", cpu_threads=threads)

    def predict(self, context, model_input, params=None):
        import numpy as np
        import soundfile as sf

        out = []
        for row in model_input.to_dict(orient="records"):
            raw = base64.b64decode(str(row.get("audio") or ""))
            if len(raw) < 1000:
                out.append({"text": "", "seconds": 0.0})
                continue
            samples, rate = sf.read(io.BytesIO(raw), dtype="float32", always_2d=False)
            if samples.ndim > 1:
                samples = samples.mean(axis=1)
            if rate != 16000:
                # The app always sends 16 kHz; a simple linear resample covers other callers.
                n = int(len(samples) * 16000 / rate)
                samples = np.interp(np.linspace(0, len(samples) - 1, n), np.arange(len(samples)), samples).astype("float32")
            segments, _info = self.model.transcribe(
                samples,
                language=str(row.get("language") or "pt"),
                initial_prompt=str(row.get("prompt") or "") or None,
                beam_size=1,
                vad_filter=True,
                condition_on_previous_text=False,
                # At most two retries when a decode repeats itself: a loop must not cost minutes of a pitch.
                temperature=[0.0, 0.2, 0.4],
            )
            text = " ".join(s.text.strip() for s in segments).strip()
            out.append({"text": text, "seconds": round(len(samples) / 16000, 2)})
        return pd.DataFrame(out)


mlflow.models.set_model(WhisperSTT())
