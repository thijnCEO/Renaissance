// Learn: concept cards in plain language, plus the laws currently at work in
// your model — so you learn physics through the thing you're building.

import { useStore } from '../app/store';
import { useKernel } from '../app/derived';
import { CONCEPTS } from '../kernel/concepts';
import { MECHANISM_CARDS, type MechanismCard } from '../app/mechanisms';
import { Section } from './fields';
import { Icon } from './icons';

export function LearnPanel() {
  const open = useStore((s) => s.concept);
  const openConcept = useStore((s) => s.openConcept);
  const mechanism = useStore((s) => MECHANISM_CARDS[s.project.name]);
  const kernel = useKernel();
  const card = open ? CONCEPTS[open] : null;
  const activeConcepts = new Set(
    [...kernel.firings.keys()].map((k) => kernel.lawById(k.split('@')[0])?.concept).filter((c): c is string => !!c),
  );

  return (
    <div className="inspector learn">
      {card ? (
        <article className="concept-card">
          <button className="link back" onClick={() => openConcept(null)}><Icon name="chevronRight" size={10} className="flip" /> All concepts</button>
          <span className="eyebrow">Concept</span>
          <h2>{card.title}</h2>
          <p className="lede">{card.idea}</p>
          <div className="concept-block"><span className="eyebrow">Picture it</span><p>{card.analogy}</p></div>
          <div className="concept-block"><span className="eyebrow">Why it matters for flight</span><p>{card.matters}</p></div>
          <div className="concept-block try"><span className="eyebrow">Try it now</span><p>{card.tryIt}</p></div>
          <LawsFor concept={card.id} />
        </article>
      ) : (
        <>
          {mechanism && <MechanismCardView card={mechanism} />}
          <Section title="Learn by building">
            <p className="hint small">Every number in Renaissance comes from a law of physics. Click any value to see which one, or start with a concept below. Highlighted ones are at work in your model right now.</p>
          </Section>
          <div className="concept-list">
            {Object.values(CONCEPTS).map((c) => (
              <button key={c.id} className={`concept-item ${activeConcepts.has(c.id) ? 'active' : ''}`} onClick={() => openConcept(c.id)}>
                <strong>{c.title}</strong>
                <span>{c.idea.split('. ')[0]}.</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** The open example's card: one simple mechanism (owner #134), what it is, where you meet it, what to watch, one number. */
function MechanismCardView({ card }: { card: MechanismCard }) {
  return (
    <article className="concept-card">
      <span className="eyebrow">Mechanism</span>
      <h2>{card.title}</h2>
      <p className="lede">{card.what}</p>
      <div className="concept-block"><span className="eyebrow">Where you meet it</span><p>{card.where}</p></div>
      <div className="concept-block try"><span className="eyebrow">Watch in Play</span><p>{card.watch}</p></div>
      <div className="concept-block"><span className="eyebrow">The number</span><p><strong>{card.number}</strong></p><p>{card.why}</p></div>
    </article>
  );
}

function LawsFor({ concept }: { concept: string }) {
  const kernel = useKernel();
  const laws = kernel.laws.filter((l) => l.concept === concept);
  if (!laws.length) return null;
  return (
    <div className="concept-block">
      <span className="eyebrow">The maths behind it</span>
      {laws.map((l) => (
        <div key={l.id} className="law compact">
          <div className="law-text"><span className="law-name">{l.name}</span><code>{l.formula}</code></div>
        </div>
      ))}
    </div>
  );
}
