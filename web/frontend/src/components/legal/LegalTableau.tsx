/**
 * Un tableau des textes légaux : des colonnes sur un grand écran, un bloc par ligne au téléphone.
 * Là, la première case sert de titre, et chacune des autres dit le nom de sa colonne (styles/cadre.css).
 * Les rôles sont écrits à la main : un tableau affiché en blocs perd les siens.
 */
export function LegalTableau({ nom, titres, lignes }: { nom: string; titres: string[]; lignes: React.ReactNode[][] }) {
  return (
    <table role="table" aria-label={nom} className="legal-tableau">
      <thead role="rowgroup">
        <tr role="row">{titres.map((t) => <th key={t} role="columnheader" scope="col">{t}</th>)}</tr>
      </thead>
      <tbody role="rowgroup">
        {lignes.map((cases, i) => (
          <tr key={i} role="row">{cases.map((c, j) => <td key={j} role="cell" data-titre={titres[j]}>{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}
