import { useState } from "react";
import { getTheme, setTheme, THEMES } from "../theme.js";

export default function Menu({ onAddMoney, onExport, onStartOver }) {
  const [theme, setCurrent] = useState(getTheme);
  const pick = (next) => {
    setTheme(next);
    setCurrent(next);
  };

  return (
    <>
      <button type="button" className="menu-button" popoverTarget="menu">Menu</button>
      <div id="menu" className="menu" popover="auto">
        <fieldset>
          <legend>Theme</legend>
          {Object.entries(THEMES).map(([key, label]) => (
            <label key={key}>
              <input type="radio" name="theme" checked={theme === key} onChange={() => pick(key)} />
              {label}
            </label>
          ))}
        </fieldset>
        <button type="button" popoverTarget="menu" onClick={onAddMoney}>Add money</button>
        <button type="button" popoverTarget="menu" onClick={onExport}>Download activity as CSV</button>
        <button type="button" popoverTarget="menu" className="loss" onClick={onStartOver}>Start over</button>
      </div>
    </>
  );
}
