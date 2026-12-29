import { useEffect, useRef, useState } from "react";
import { describeCommand, parseCommand } from "../commands.js";
import { useSubmit } from "../useSubmit.js";

export default function CommandLine({ onRun }) {
  const [text, setText] = useState("");
  const [past, setPast] = useState([]); // what was run before, newest first
  const [recalled, setRecalled] = useState(-1);
  const input = useRef(null);

  const command = parseCommand(text);
  const { submit, busy, error, clearError } = useSubmit(async () => {
    if (!command) return;
    if (command.type === "unclear") throw new Error(command.message);
    await onRun(command);
    setPast([text, ...past]);
    setRecalled(-1);
    setText("");
  });

  // slash jumps here from anywhere, unless its being typed into something
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input, select, dialog")) return;
      e.preventDefault();
      input.current.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const type = (value) => {
    clearError();
    setText(value);
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      type("");
      input.current.blur();
    }
    // up and down go through old commands, same as a real terminal
    const move = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    const next = Math.min(Math.max(recalled + move, -1), past.length - 1);
    setRecalled(next);
    type(past[next] ?? "");
  };

  const hint = describeCommand(command);
  return (
    <form className="command" onSubmit={submit}>
      <label>
        <span aria-hidden="true">&gt;</span>
        <span className="visually-hidden">Command</span>
        <input
          ref={input} type="text" placeholder="Try buy 5 aapl, or help" enterKeyHint="go" aria-describedby="command-note"
          autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck="false"
          value={text} onChange={(e) => type(e.target.value)} onKeyDown={onKeyDown}
        />
      </label>
      <p id="command-note" className={error ? "note error" : "note"} role={error ? "alert" : undefined}>
        {error || (busy ? "Working on it" : hint ? `Enter to ${hint}` : "")}
      </p>
    </form>
  );
}
