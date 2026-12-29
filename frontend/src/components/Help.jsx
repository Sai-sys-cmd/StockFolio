import { COMMANDS } from "../commands.js";
import Dialog from "./Dialog.jsx";

export default function Help({ onClose }) {
  return (
    <Dialog title="Commands" className="help" onClose={onClose}>
      <h2>Commands</h2>
      <p className="dim">Press / from anywhere to start typing one. Up and down go through the ones you&apos;ve used.</p>
      <dl>
        {COMMANDS.map(([command, does]) => (
          <div key={command}>
            <dt>{command}</dt>
            <dd>{does}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
