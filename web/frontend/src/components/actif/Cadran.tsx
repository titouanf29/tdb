/**
 * La note du jour, lue comme une boussole : l'aiguille penche vers la baisse, vers la hausse, ou reste au milieu.
 * Les trois zones sont celles du moteur (sous 40, de 40 à 60, au-dessus). Le texte à côté dit la même chose en mots.
 */
const CX = 120, CY = 116, R = 92;

const point = (note: number) => {
  const t = Math.PI * (1 - note / 100);
  return `${(CX + R * Math.cos(t)).toFixed(1)} ${(CY - R * Math.sin(t)).toFixed(1)}`;
};

export function Cadran({ note }: Readonly<{ note: number }>) {
  const n = Math.max(0, Math.min(100, note));
  const zone = (de: number, a: number, couleur: string) =>
    <path d={`M${point(de)}A${R} ${R} 0 0 1 ${point(a)}`} fill="none" stroke={couleur} strokeWidth="13" />;
  return (
    <div className="cadran" role="img" aria-label={`Note\u00a0: ${n} sur 100, de la baisse à la hausse`}>
      <svg viewBox="0 0 240 134" aria-hidden>
        {zone(0, 39.2, "#E3A5AC")}
        {zone(40.8, 59.2, "var(--sable)")}
        {zone(60.8, 100, "#93CDB0")}
        <g className="cadran-aiguille" style={{ transform: `rotate(${(n / 100) * 180 - 90}deg)` }}>
          <path d={`M${CX} ${CY - 74}L${CX + 8.5} ${CY}H${CX - 8.5}Z`} fill="var(--corail)" />
        </g>
        <circle cx={CX} cy={CY} r="13" fill="var(--petrole)" />
        <circle cx={CX} cy={CY} r="4.5" fill="var(--ivoire)" />
      </svg>
      <div className="cadran-bouts" aria-hidden><span>Baisse</span><span>Hausse</span></div>
    </div>
  );
}
