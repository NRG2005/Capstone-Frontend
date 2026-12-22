import { Expander } from '@/components/module/Accordion'
import { Field, Select } from '@/components/module/primitives'
import { RangeSlider } from '@/components/module/Slider'
import { Switch } from '@/components/module/Switch'
import type { CleanerSettings, Thresholds } from '../api'

const WHISPER = [
  ['tiny', 'tiny — fastest, lowest accuracy'], ['base', 'base'], ['small', 'small'],
  ['medium', 'medium — best balance (default)'], ['large-v3', 'large-v3 — most accurate, slowest'],
]
const LANGS: [string, string][] = [
  ['en', 'English'], ['hi', 'Hindi'], ['te', 'Telugu'], ['ta', 'Tamil'], ['kn', 'Kannada'], ['', 'Auto-detect'],
]
const THRESHOLD_LABELS: Record<keyof Thresholds, string> = {
  scolding: 'Scolding', attendance: 'Attendance', tech_setup: 'Tech setup', off_topic_boundary: 'Off-topic at boundaries', filler: 'Filler',
}

function Row({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <Field label={`${label} — ${value}`}>{children}</Field>
  )
}

/** Every knob from the notebook's CFG and tuning guide. */
export function SettingsForm({ value, onChange, showTranscription = true }: {
  value: CleanerSettings; onChange: (v: CleanerSettings) => void; showTranscription?: boolean
}) {
  const set = <K extends keyof CleanerSettings>(k: K, v: CleanerSettings[K]) => onChange({ ...value, [k]: v })

  return (
    <div className="flex flex-col gap-5">
      {showTranscription && (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Whisper model" hint="Transcription accuracy vs speed. 'medium' is the best balance on a T4.">
            <Select value={value.whisper_model} onChange={(e) => set('whisper_model', e.target.value)}>
              {WHISPER.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Language" hint="Spoken language of the lecture.">
            <Select value={value.language ?? ''} onChange={(e) => set('language', e.target.value || null)}>
              {LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
        </div>
      )}

      <Expander title="Cutting behaviour" meta="pauses · padding · merging">
        <div className="flex flex-col gap-5">
          <Row label="Minimum silence to cut" value={`${value.min_silence_sec.toFixed(1)} s`}>
            <RangeSlider value={value.min_silence_sec} onValueChange={(v) => set('min_silence_sec', v)} min={0.3} max={3} step={0.1} />
          </Row>
          <Row label="Mid-sentence pause to cut" value={`${value.mid_sentence_pause_sec.toFixed(1)} s`}>
            <RangeSlider value={value.mid_sentence_pause_sec} onValueChange={(v) => set('mid_sentence_pause_sec', v)} min={0.5} max={6} step={0.1} />
          </Row>
          <Row label="Extra scrutiny at start/end of class" value={`${value.boundary_window_min.toFixed(0)} min`}>
            <RangeSlider value={value.boundary_window_min} onValueChange={(v) => set('boundary_window_min', v)} min={0} max={15} step={1} />
          </Row>
          <Row label="Drop kept segments shorter than" value={`${value.min_segment_duration_sec.toFixed(1)} s`}>
            <RangeSlider value={value.min_segment_duration_sec} onValueChange={(v) => set('min_segment_duration_sec', v)} min={0.5} max={10} step={0.5} />
          </Row>
          <Row label="Merge kept segments closer than" value={`${value.merge_gap_sec.toFixed(1)} s`}>
            <RangeSlider value={value.merge_gap_sec} onValueChange={(v) => set('merge_gap_sec', v)} min={0.1} max={3} step={0.1} />
          </Row>
          <Row label="Padding around kept segments" value={`${value.segment_padding_sec.toFixed(2)} s`}>
            <RangeSlider value={value.segment_padding_sec} onValueChange={(v) => set('segment_padding_sec', v)} min={0} max={1} step={0.05} />
          </Row>
        </div>
      </Expander>

      <Expander title="Classifier thresholds" meta="lower removes more">
        <p className="mb-4 text-[12px] leading-relaxed text-fog-500">
          Model scores, not probabilities. Lower values cut more of that category but may remove real teaching —
          check the removal log after a run.
        </p>
        <div className="flex flex-col gap-5">
          {(Object.keys(THRESHOLD_LABELS) as (keyof Thresholds)[]).map((k) => (
            <Row key={k} label={THRESHOLD_LABELS[k]} value={value.thresholds[k].toFixed(2)}>
              <RangeSlider value={value.thresholds[k]} onValueChange={(v) => set('thresholds', { ...value.thresholds, [k]: v })} min={0.05} max={0.95} step={0.01} />
            </Row>
          ))}
        </div>
      </Expander>

      <Expander title="Voice activity (VAD) override" meta="default: from the speaker profile">
        <div className="flex flex-col gap-5">
          <Switch
            checked={value.vad_threshold !== null}
            onCheckedChange={(on) => set('vad_threshold', on ? 0.3 : null)}
            label="Set the VAD threshold manually"
            hint="By default it is derived from the teacher's loudness and background noise. Stricter (0.40) ignores noise; looser (0.10) keeps quiet speech."
          />
          {value.vad_threshold !== null && (
            <Row label="VAD threshold" value={value.vad_threshold.toFixed(2)}>
              <RangeSlider value={value.vad_threshold} onValueChange={(v) => set('vad_threshold', v)} min={0.05} max={0.7} step={0.01} />
            </Row>
          )}
          <Switch
            checked={value.speech_pad_ms !== null}
            onCheckedChange={(on) => set('speech_pad_ms', on ? 300 : null)}
            label="Set speech edge padding manually"
          />
          {value.speech_pad_ms !== null && (
            <Row label="Speech padding" value={`${value.speech_pad_ms} ms`}>
              <RangeSlider value={value.speech_pad_ms} onValueChange={(v) => set('speech_pad_ms', v)} min={0} max={800} step={50} />
            </Row>
          )}
        </div>
      </Expander>

      <Expander title="Video output" meta="quality · encoder">
        <div className="flex flex-col gap-5">
          <Row label="Quality (CRF)" value={`${value.video_crf} — ${value.video_crf <= 20 ? 'high quality' : value.video_crf >= 26 ? 'small file' : 'balanced'}`}>
            <RangeSlider value={value.video_crf} onValueChange={(v) => set('video_crf', v)} min={18} max={28} step={1} />
          </Row>
          <Switch
            checked={value.use_gpu_encoding}
            onCheckedChange={(v) => set('use_gpu_encoding', v)}
            label="Use GPU video encoding (NVENC)"
            hint="Used automatically when an NVIDIA GPU is available; falls back to the CPU encoder on any error."
          />
        </div>
      </Expander>
    </div>
  )
}
