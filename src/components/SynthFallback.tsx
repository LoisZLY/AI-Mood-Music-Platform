import { useEffect, useRef, useState } from 'react';

interface MusicParams {
  tempo: number;
  key: string; // e.g., 'C', 'Am', 'F', 'D'
  mood_tag: string;
}

function noteToFreq(note: string) {
  // Basic map for common notes (only natural notes used here)
  const map: Record<string, number> = {
    C: 261.63,
    D: 293.66,
    E: 329.63,
    F: 349.23,
    G: 392.0,
    A: 440.0,
    B: 493.88,
  };
  return map[note] || 261.63;
}

function getChordFrequencies(root: string, progressionIndex: number) {
  // Very simple chord progressions: I, V, vi, IV in major
  const roots = ['C', 'G', 'A', 'F'];
  const r = roots[progressionIndex % roots.length];
  const base = noteToFreq(r);
  return [base, base * 1.2599, base * 1.4983]; // root, major 3rd, perfect 5th approx
}

export default function SynthFallback({ musicParams }: { musicParams: MusicParams }) {
  const ctxRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    return () => {
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function start() {
    if (playing) return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ac = new AudioCtx();
    ctxRef.current = ac;

    const beatMs = (60 / Math.max(30, musicParams.tempo)) * 1000;
    let idx = 0;

    const playOne = () => {
      const freqs = getChordFrequencies(musicParams.key, idx);
      const now = ac.currentTime;

      const master = ac.createGain();
      master.gain.value = 0.2;
      master.connect(ac.destination);

      freqs.forEach((f, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = i === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.12 / (i + 1), now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (beatMs / 1000) * 0.95);
        osc.connect(gain);
        gain.connect(master);
        osc.start(now);
        osc.stop(now + (beatMs / 1000) * 0.98);
      });

      idx++;
    };

    // play immediately then schedule interval
    playOne();
    const id = window.setInterval(playOne, beatMs);
    intervalRef.current = id;
    setPlaying(true);
  }

  function stop() {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (ctxRef.current) {
      try {
        ctxRef.current.close();
      } catch (e) {
        // ignore
      }
      ctxRef.current = null;
    }
    setPlaying(false);
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2 items-center">
        <button
          type="button"
          onClick={() => (playing ? stop() : start())}
          className={`px-3 py-2 rounded-lg bg-gradient-to-r from-purple-600 to-blue-600 text-white`}
        >
          {playing ? '停止占位音乐' : '试听占位音乐'}
        </button>
        <span className="text-sm text-gray-600">基于心情实时合成（占位）</span>
      </div>
      <div className="text-xs text-gray-500">按节拍播放简单和弦循环 — 非最终生成音频，仅供体验</div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => exportWav(8)}
          className={`px-3 py-2 rounded-lg border bg-white text-gray-700`}
        >
          导出 WAV（8s）
        </button>
        <span className="text-xs text-gray-500">导出当前占位合成为 WAV 文件以便下载</span>
      </div>
    </div>
  );
}

async function exportWav(durationSeconds = 8, musicParams?: MusicParams) {
  try {
    const sampleRate = 44100;
    const offline = new (window.OfflineAudioContext || (window as any).webkitOfflineAudioContext)(2, sampleRate * durationSeconds, sampleRate);

    // Simple chord scheduling: play one chord per beat
    const beatMs = (60 / Math.max(30, musicParams?.tempo || 120)) * 1000;
    let time = 0;
    let idx = 0;

    function noteToFreqLocal(note: string) {
      const map: Record<string, number> = { C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.0, A: 440.0, B: 493.88 };
      return map[note] || 261.63;
    }

    function getChordFreqsLocal(progIdx: number) {
      const roots = ['C', 'G', 'A', 'F'];
      const r = roots[progIdx % roots.length];
      const base = noteToFreqLocal(r);
      return [base, base * 1.2599, base * 1.4983];
    }

    while (time < durationSeconds) {
      const freqs = getChordFreqsLocal(idx);
      const now = time;
      const master = offline.createGain();
      master.gain.value = 0.2;
      master.connect(offline.destination);

      freqs.forEach((f, i) => {
        const osc = offline.createOscillator();
        const gain = offline.createGain();
        osc.type = i === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.12 / (i + 1), now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (beatMs / 1000) * 0.95);
        osc.connect(gain);
        gain.connect(master);
        osc.start(now);
        osc.stop(now + (beatMs / 1000) * 0.98);
      });

      idx++;
      time += beatMs / 1000;
    }

    const rendered = await offline.startRendering();

    // convert AudioBuffer to WAV
    const wav = audioBufferToWav(rendered);
    const blob = new Blob([wav], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `mood-fallback-${Date.now()}.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (e) {
    console.error('Export WAV failed', e);
  }
}

// minimal WAV encoding from AudioBuffer
function audioBufferToWav(buffer: AudioBuffer) {
  const numOfChan = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;

  let interleaved;
  if (numOfChan === 2) {
    interleaved = interleave(buffer.getChannelData(0), buffer.getChannelData(1));
  } else {
    interleaved = buffer.getChannelData(0);
  }

  const bufferLength = interleaved.length * (bitDepth / 8) + 44;
  const arrayBuffer = new ArrayBuffer(bufferLength);
  const view = new DataView(arrayBuffer);

  /* RIFF identifier */ writeString(view, 0, 'RIFF');
  /* file length */ view.setUint32(4, 36 + interleaved.length * 2, true);
  /* RIFF type */ writeString(view, 8, 'WAVE');
  /* format chunk identifier */ writeString(view, 12, 'fmt ');
  /* format chunk length */ view.setUint32(16, 16, true);
  /* sample format (raw) */ view.setUint16(20, format, true);
  /* channel count */ view.setUint16(22, numOfChan, true);
  /* sample rate */ view.setUint32(24, sampleRate, true);
  /* byte rate (sample rate * block align) */ view.setUint32(28, sampleRate * numOfChan * (bitDepth / 8), true);
  /* block align (channel count * bytes per sample) */ view.setUint16(32, numOfChan * (bitDepth / 8), true);
  /* bits per sample */ view.setUint16(34, bitDepth, true);
  /* data chunk identifier */ writeString(view, 36, 'data');
  /* data chunk length */ view.setUint32(40, interleaved.length * 2, true);

  // write the PCM samples
  floatTo16BitPCM(view, 44, interleaved);

  return view;
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

function floatTo16BitPCM(output: DataView, offset: number, input: Float32Array) {
  for (let i = 0; i < input.length; i++, offset += 2) {
    let s = Math.max(-1, Math.min(1, input[i]));
    s = s < 0 ? s * 0x8000 : s * 0x7fff;
    output.setInt16(offset, s, true);
  }
}

function interleave(inputL: Float32Array, inputR: Float32Array) {
  const length = inputL.length + inputR.length;
  const result = new Float32Array(length);
  let index = 0;
  let inputIndex = 0;
  while (index < length) {
    result[index++] = inputL[inputIndex];
    result[index++] = inputR[inputIndex];
    inputIndex++;
  }
  return result;
}
