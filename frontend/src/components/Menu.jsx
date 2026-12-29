export default function Menu({ onAddMoney, onExport, onHelp, onStartOver }) {
  return (
    <>
      <button type="button" className="menu-button" popoverTarget="menu">Menu</button>
      <div id="menu" className="menu" popover="auto">
        <button type="button" popoverTarget="menu" onClick={onAddMoney}>Add money</button>
        <button type="button" popoverTarget="menu" onClick={onExport}>Download activity as CSV</button>
        <button type="button" popoverTarget="menu" onClick={onHelp}>See every command</button>
        <button type="button" popoverTarget="menu" className="loss" onClick={onStartOver}>Start over</button>
      </div>
    </>
  );
}
