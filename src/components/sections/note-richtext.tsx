import type { CSSProperties } from "react";

import { safeImageSrc } from "@/lib/media";

type PlatformCard = {
  name: string;
  logo: string;
  accepts: string[];
  fit: string;
  accent?: string;
};

type CompareRow = {
  name: string;
  logo?: string;
  value: string;
  fit: string;
};

export function NotePlatformGrid({
  cards,
  showSummary = false,
}: {
  cards: PlatformCard[];
  showSummary?: boolean;
}) {
  return (
    <div className="note-platform-grid" role="list">
      {cards.map((card) => (
        <div
          className="note-platform-card"
          key={card.name}
          role="listitem"
          style={card.accent ? ({ "--note-platform-accent": card.accent } as CSSProperties) : undefined}
        >
          <span className="note-platform-logo">
            <img src={safeImageSrc(card.logo)} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" />
          </span>
          <strong>{card.name}</strong>
          {card.accepts.length ? (
            <span className="note-platform-chips">
              {card.accepts.map((item) => <small key={item}>{item}</small>)}
            </span>
          ) : null}
          <span className="note-platform-fit-label">{card.fit ? "适合" : ""}</span>
          <p>{card.fit}</p>
        </div>
      ))}
      {showSummary ? (
        <div className="note-platform-card note-platform-summary" role="listitem">
          <span className="note-platform-summary-title">{cards.length} 家 MoR</span>
          <small>PLATFORM LINEUP</small>
          <ul>
            {cards.map((card) => (
              <li key={card.name}>
                <span><img src={safeImageSrc(card.logo)} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" /></span>
                {card.name}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export function NoteCompare({
  rows,
  headers = [],
}: {
  rows: CompareRow[];
  headers?: string[];
}) {
  const labels = [
    headers[0] || "平台 / 场景",
    headers[1] || "到手",
    headers[2] || "适合",
  ];

  return (
    <div className="note-compare-wrap">
      <table className="note-compare">
        <thead>
          <tr>
            {labels.map((label) => <th key={label}>{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td>
                <span className="note-compare-platform">
                  {row.logo ? <img src={safeImageSrc(row.logo)} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" /> : null}
                  {row.name}
                </span>
              </td>
              <td data-label={labels[1]}>{row.value}</td>
              <td data-label={labels[2]}>{row.fit}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
