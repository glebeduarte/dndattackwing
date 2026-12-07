import { useEffect, useRef } from 'react';
import { analyzeLegion } from '../engine/analyzer';
import { Link } from './router';
import { useStore } from '../store';
import { InsightView } from './InsightView';
import { tt } from '../i18n/t';

export function AnalyzerDialog({ onClose }: { onClose(): void }) {
  const { legion, settings, name } = useStore();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const a = analyzeLegion(legion, settings.target);
  return (
    <dialog ref={ref} className="dialog an-dialog" onClose={onClose} aria-labelledby="an-title">
      <form method="dialog" className="dialog-body">
        <header className="dialog-head">
          <h2 id="an-title">{tt("Análise da legião")}</h2>
          <button className="icon-btn" aria-label={tt("Fechar")} value="close">×</button>
        </header>
        {!a ? (
          <div className="empty-state">
            <p className="empty-title">{tt("A legião está vazia")}</p>
            <p className="muted">{tt("A análise mede uso dos pontos, slots, ativações, poder de fogo, resistência, sinergia e mobilidade, e sugere como jogar. Para isso ela precisa de pelo menos uma criatura.")}</p>
            <div className="empty-actions">
              <button className="btn btn-primary" value="close">{tt("Escolher criaturas")}</button>
              <Link className="btn btn-secondary" to="/gerador" onClick={() => ref.current?.close()}>{tt("Gerar uma legião")}</Link>
            </div>
          </div>
        ) : (
          <>
            <div className="an-top">
              <div className={`an-score${a.score >= 68 ? ' is-good' : a.score >= 55 ? ' is-mid' : ' is-low'}`}><b className="num">{a.score}</b><small>{tt("de 100")}</small></div>
              <div>
                <p className="an-verdict">{a.verdict}</p>
                <p className="muted">{name}  {tt("· estilo")} <b>{a.archetype}</b></p>
              </div>
            </div>
            <ul className="an-metrics">
              {a.metrics.map((m) => (
                <li key={m.id}>
                  <div className="an-m-head"><span>{m.label}</span><span className="num">{m.score}</span></div>
                  <div className="an-bar"><i style={{ width: `${m.score}%` }} /></div>
                  <p>{m.text}</p>
                </li>
              ))}
            </ul>
            <div className="an-cols">
              {a.strengths.length > 0 && <section><h3>{tt("Pontos fortes")}</h3><ul>{a.strengths.map((x) => <li key={x}>{x}</li>)}</ul></section>}
              {a.risks.length > 0 && <section className="an-risk"><h3>{tt("Riscos")}</h3><ul>{a.risks.map((x) => <li key={x}>{x}</li>)}</ul></section>}
            </div>
            <InsightView insight={a.insight} />
            <section className="an-strat"><h3>{tt("Como jogar com ela")}</h3><ol>{a.strategy.map((x) => <li key={x}>{x}</li>)}</ol></section>
            {a.tips.length > 0 && <section><h3>{tt("Ajustes sugeridos")}</h3><ul>{a.tips.map((x) => <li key={x}>{x}</li>)}</ul></section>}
            <p className="muted an-note">{tt("A análise usa os números das cartas e os princípios do jogo (pontos, ativações, iniciativa, dados esperados, ações exigidas pelas melhorias) e lê o texto de cada habilidade para achar combinações, atritos e o momento de usar. Não conhece a legião do adversário nem o cenário.")}</p>
          </>
        )}
      </form>
    </dialog>
  );
}
