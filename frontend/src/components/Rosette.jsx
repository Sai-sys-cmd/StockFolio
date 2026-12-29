// the spirograph pattern from the corner of a banknote. every note gets its own number of petals
export default function Rosette({ petals }) {
  const rings = Array.from({ length: 10 }, (_, ring) => {
    const turn = (ring / 10) * ((2 * Math.PI) / petals);
    const points = Array.from({ length: 241 }, (_, i) => {
      const angle = (i / 240) * 2 * Math.PI;
      const r = 30 + 17 * Math.cos(petals * angle + turn * petals);
      return `${(50 + r * Math.cos(angle)).toFixed(1)} ${(50 + r * Math.sin(angle)).toFixed(1)}`;
    });
    return <path key={ring} d={`M${points.join("L")}Z`} />;
  });
  return <svg className="rosette" viewBox="0 0 100 100" aria-hidden="true">{rings}</svg>;
}
