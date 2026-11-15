/**
 * Voice/typed command box for the VoiceOS bonus. VoiceOS types dictated speech into this input.
 * The text is applied automatically once typing pauses (or at once on Enter), parsed by the pure
 * `parseVoiceCommands`, and read back in a polite live region. The example chips are the backup
 * if the microphone fails during the live demo; three are shown and the rest sit behind "More". Parsing and wording live in `simulation/`; this
 * component only handles timing, focus and rendering.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { parseVoiceCommands, VOICE_EXAMPLES, type ScenarioName, type VoiceCommand } from "../simulation/voiceCommands";
import { describeCommands, describeUnknownRoads, describeUnrecognized } from "../simulation/voiceFeedback";
import "./CommandBox.css";

/**
 * Quiet time before typed text is applied. VoiceOS types a whole phrase in quick bursts, so this
 * must be longer than the gap between bursts but short enough to feel instant to the presenter.
 */
const AUTO_APPLY_DELAY_MS = 1200;

/** Key that focuses the box from anywhere on the page (the common "search" shortcut). */
const FOCUS_SHORTCUT = "/";

/** Example chips shown before "More" is pressed: enough to teach the phrasing without a wall of pills. */
const VISIBLE_EXAMPLES = 3;

interface CommandBoxProps {
  scenarioNames: readonly ScenarioName[];
  onCommands: (commands: VoiceCommand[]) => void;
  /** True once the VoiceOS agent has connected (dev server only); otherwise speech arrives as dictation. */
  agentConnected: boolean;
}

interface Feedback {
  heard: string;
  confirmation: string;
  miss: string;
}

/** True when the user is already typing somewhere, so "/" must type a slash rather than steal focus. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** Microphone glyph. Decorative only: the visible label carries the meaning. */
function MicIcon() {
  return (
    <svg className="command-mic" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path d="M6 11a6 6 0 0 0 12 0M12 17v4M8 21h8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Text box that turns spoken or typed phrases into evacuation commands. */
function CommandBox({ scenarioNames, onCommands, agentConnected }: CommandBoxProps) {
  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [showAllExamples, setShowAllExamples] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // The parent re-renders on every live-feed tick. Reading the latest props through a ref keeps
  // those re-renders from restarting the debounce timer and delaying the command indefinitely.
  const latest = useRef({ scenarioNames, onCommands });
  useEffect(() => {
    latest.current = { scenarioNames, onCommands };
  }, [scenarioNames, onCommands]);

  // Stable across renders (it reads props through `latest`), so the debounce below depends on text only.
  const apply = useCallback((raw: string) => {
    const heard = raw.trim();
    setText("");
    if (heard === "") return;
    const { scenarioNames: names, onCommands: send } = latest.current;
    const { commands, unrecognized, unknownRoads } = parseVoiceCommands(heard, names);
    if (commands.length > 0) send(commands);
    setFeedback({ heard, confirmation: describeCommands(commands, names), miss: [describeUnknownRoads(unknownRoads), describeUnrecognized(unrecognized)].filter(Boolean).join(" ") });
  }, []);

  useEffect(() => {
    if (text.trim() === "") return undefined;
    const timer = window.setTimeout(() => apply(text), AUTO_APPLY_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text, apply]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== FOCUS_SHORTCUT || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    apply(text);
  };

  return (
    <section className="command-box" aria-labelledby="command-label">
      <form onSubmit={onSubmit} className="command-row">
        <label id="command-label" htmlFor="command-input" className="command-label">
          <MicIcon />
          Voice
        </label>
        <span className="command-field">
          <input
            id="command-input"
            ref={inputRef}
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={text}
            placeholder="Say or type a command"
            title="Press / to focus this box, then speak with VoiceOS"
            aria-describedby="command-hint command-feedback"
            onChange={(event) => setText(event.target.value)}
          />
          <kbd className="command-key" aria-hidden="true">{FOCUS_SHORTCUT}</kbd>
        </span>
        <p id="command-hint" className="visually-hidden">Press slash to focus this box, then speak with VoiceOS.</p>
        <span className={agentConnected ? "command-link command-link-agent" : "command-link"} role="status">
          <span aria-hidden="true">{agentConnected ? "● " : "○ "}</span>
          {agentConnected ? "VoiceOS agent connected" : "Dictation mode"}
        </span>
      </form>

      <div id="command-feedback" className="command-feedback" aria-live="polite">
        {feedback && (
          <>
            <p className="command-heard">Heard: “{feedback.heard}”</p>
            {feedback.confirmation && <p className="command-ok"><span aria-hidden="true">✓ </span>{feedback.confirmation}</p>}
            {feedback.miss && <p className="command-miss"><span aria-hidden="true">? </span>{feedback.miss}</p>}
          </>
        )}
      </div>

      <div className="command-examples" role="group" aria-label="Example commands (click to run)">
        {VOICE_EXAMPLES.slice(0, showAllExamples ? undefined : VISIBLE_EXAMPLES).map((example) => (
          <button key={example} type="button" className="command-chip" onClick={() => apply(example)}>
            {example}
          </button>
        ))}
        {VOICE_EXAMPLES.length > VISIBLE_EXAMPLES && (
          <button type="button" className="command-more" aria-expanded={showAllExamples} onClick={() => setShowAllExamples((shown) => !shown)}>
            {showAllExamples ? "Fewer" : "More"}
          </button>
        )}
      </div>
    </section>
  );
}

export default CommandBox;
