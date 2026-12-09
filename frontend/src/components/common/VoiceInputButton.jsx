import { useState, useRef } from 'react';
import { Mic, MicOff } from 'lucide-react';

/**
 * Optional browser Web Speech API dictation helper for voice-based reporting/search.
 */
export default function VoiceInputButton({ onTranscript }) {
  const SpeechRecognition =
    typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
  const [listening, setListening] = useState(false);
  const recRef = useRef(null);

  if (!SpeechRecognition) {
    return null;
  }

  const toggle = () => {
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (evt) => {
      const text = evt.results?.[0]?.[0]?.transcript;
      if (text) onTranscript(text);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <button
      type="button"
      onClick={toggle}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
        listening
          ? 'bg-rose-600 text-white border-rose-500 animate-pulse'
          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
      }`}
      title={listening ? 'Stop voice dictation' : 'Dictate with microphone'}
    >
      {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
      {listening ? 'Listening...' : 'Voice Input'}
    </button>
  );
}
