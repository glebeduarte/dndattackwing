import { download, parseLegionText, pickFile, savedToText } from '../legionFile';
import { PageHead } from '../ui/PageHead';
import { useEffect } from 'react';
import { Link, useNavigate, useParams } from '../ui/router';
import { Legion, loadLegionFromCode, Upgrade } from '../engine/engine';
import type { CreatureData, UpgradeData } from '../engine/types';
import { GameIcon, SLOT_LABEL } from '../ui/bits';
import { catalog, useStore } from '../store';
import { CreatureCard, UpgradeCard } from '../ui/Cards';
import { Shell } from '../ui/Shell';
import { LANG, siteUrl, tt } from '../i18n/t';

/* /link/:code abre uma legião compartilhada (aceita o formato do site original). */
export function LinkRoute() {
  const { code = '' } = useParams();
  const { replace, notify } = useStore();
  const navigate = useNavigate();
  useEffect(() => {
    const { legion, problems } = loadLegionFromCode(code, catalog);
    if (legion.creatures.length) {
      replace(legion, tt("Legião compartilhada"));
      notify(problems.length ? 'error' : 'ok', problems.length ? problems.join(' ') : tt("Legião aberta: {0} criaturas, {1} pts.", legion.creatures.length, legion.totalCost()));
    } else {
      notify('error', problems[0] ?? tt("Este link não traz nenhuma criatura."));
    }
    navigate('/construtor', { replace: true });
  }, [code]);
  return null;
}

export function SavedPage() {
  const { saved, loadSaved, deleteSaved, notify, savedId, importSaved, user, cloud } = useStore();
  const doImport = async () => {
    const t = await pickFile();
    if (t == null) return;
    const list = parseLegionText(t);
    if (!list.length) return notify('error', tt("Nenhuma legião encontrada no arquivo."));
    const n = importSaved(list);
    notify('ok', n ? tt("{0} legião(ões) importada(s).", n) : tt("Essas legiões já estavam salvas."));
  };
  const navigate = useNavigate();
  const fmt = new Intl.DateTimeFormat(LANG === 'en' ? 'en-US' : 'pt-BR', { dateStyle: 'short', timeStyle: 'short' });

  return (
    <Shell>
      <div className="page">
        <PageHead group="Montar" title={tt("Legiões salvas")} stats={[[saved.length, saved.length === 1 ? tt("legião") : tt("legiões")]]} actions={<>
          <button className="btn btn-secondary" onClick={doImport}>{tt("Importar arquivo")}</button>
          <button className="btn btn-secondary" disabled={!saved.length} onClick={() => download(tt("legioes-attack-wing-{0}.txt", new Date().toISOString().slice(0, 10)), savedToText(saved))}>{tt("Exportar todas")}</button>
          <Link className="btn btn-primary" to="/construtor">{tt("Abrir o construtor")}</Link>
        </>}>
          
          {user ? tt("Ficam na sua conta e abrem em qualquer aparelho em que você entrar. Exporte um arquivo de texto para guardar uma cópia.")
            : cloud ? <>{tt("Ficam neste navegador.")} <Link className="text-link" to="/conta">{tt("Entre na conta")}</Link> {tt("para guardar e abrir em outro aparelho, ou exporte um arquivo de texto.")}</>
            : tt("Ficam neste navegador. Exporte um arquivo de texto para guardar uma cópia ou abrir em outro aparelho.")}
        </PageHead>

        {saved.length === 0 ? (
          <div className="empty-state">
            <p className="empty-title">{tt("Nenhuma legião salva ainda")}</p>
            <p className="muted">{tt("As legiões que você salvar no construtor aparecem aqui, prontas para abrir, imprimir ou levar para a partida contra a IA.")}</p>
            <div className="empty-actions">
              <Link className="btn btn-primary" to="/construtor">{tt("Montar no construtor")}</Link>
              <Link className="btn btn-secondary" to="/gerador">{tt("Gerar uma legião")}</Link>
              <button className="btn btn-secondary" onClick={doImport}>{tt("Importar de um arquivo")}</button>
            </div>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>{tt("Legião")}</th>
                <th>{tt("Criaturas")}</th>
                <th className="num">{tt("Cartas")}</th>
                <th className="num">{tt("Custo")}</th>
                <th className="num">{tt("Atualizada")}</th>
                <th><span className="sr-only">{tt("Ações")}</span></th>
              </tr>
            </thead>
            <tbody>
              {saved.map((s) => (
                <tr key={s.id}>
                  <td className="t-name">
                    {s.name}
                    {s.id === savedId && <span className="pill pill-neutral">{tt("Aberta")}</span>}
                  </td>
                  <td className="t-sub">{s.creatures.join(', ') || '–'}</td>
                  <td className="num">{s.cards}</td>
                  <td className="num">{s.cost} pts</td>
                  <td className="num">{fmt.format(new Date(s.updated))}</td>
                  <td className="t-actions">
                    <button className="btn btn-secondary btn-sm" onClick={() => { loadSaved(s); navigate('/construtor'); }}>{tt("Abrir")}</button>
                    <button
                      className="btn btn-text btn-sm"
                      onClick={async () => {
                        const url = siteUrl(`/link/${s.code}`);
                        try {
                          await navigator.clipboard.writeText(url);
                          notify('ok', tt("Link copiado."));
                        } catch {
                          window.prompt(tt("Copie o link:"), url);
                        }
                      }}
                    >
                      
                      {tt("Copiar link")}
                    </button>
                    <button className="btn btn-text btn-sm btn-danger" onClick={() => window.confirm(tt("Excluir {0}?", s.name)) && deleteSaved(s.id)}>{tt("Excluir")}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Shell>
  );
}

export function CardPage({ kind }: { kind: 'creature' | 'upgrade' }) {
  const { id = '' } = useParams();
  const { mutate } = useStore();
  const uid = Number(id);
  const c = kind === 'creature' ? catalog.creatureByUid.get(uid) : undefined;
  const u = kind === 'upgrade' ? catalog.upgradeByUid.get(uid) : undefined;
  const name = c?.name ?? u?.name;
  useEffect(() => {
    document.title = name ? tt("{0} · Attack Wing", name) : tt("Carta não encontrada · Attack Wing");
    return () => {
      document.title = tt("Attack Wing · Construtor de legião");
    };
  }, [name]);

  return (
    <Shell>
      <div className="page card-page">
        {!name ? (
          <>
            <PageHead group="Consultar" title={tt("Carta não encontrada")} actions={<Link className="btn btn-secondary" to="/construtor">{tt("Voltar ao construtor")}</Link>}>
              
              {tt("Nenhuma carta com o número")} {id}.
            </PageHead>
          </>
        ) : (
          <>
            <PageHead group="Consultar" title={name} stats={[[(c ?? u)!.cost, 'pontos']]} actions={<>
              <Link className="btn btn-secondary" to="/construtor">{tt("Voltar ao construtor")}</Link>
              {c && (
                <button className="btn btn-primary" onClick={() => mutate((l) => l.addCreature(c), tt("{0} entrou na legião.", c.name))}>
                  
                  {tt("Adicionar à legião")}
                </button>
              )}
            </>}>
              {c ? tt("Criatura · {0} · nível {1}", c.classtype, c.level) : u ? tt("Upgrade · {0}", u.classtype) : ''}
            </PageHead>
            <div className="card-page-body">
              <div className="cp-card">
                {c && <CreatureCard data={c} full />}
                {u && <UpgradeCard data={u} full />}
              </div>
              {c && <FitsCreature data={c} />}
              {u && <FitsUpgrade data={u} />}
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}

/* Os upgrades que cabem nesta criatura sozinha, por tipo de slot, com o custo nela. */
function FitsCreature({ data }: { data: CreatureData }) {
  const l = new Legion();
  l.addCreature(data);
  const c = l.creatures[0];
  const rows = catalog.upgrades
    .map((u) => new Upgrade(u))
    .filter((u) => l.canCreatureEquipUpgrade(c, u))
    .map((u) => ({ u, cost: u.costForCreature(c, l) }));
  const groups = [...new Set(rows.map((r) => r.u.upgrade))];
  return (
    <section className="cp-fits" aria-labelledby="fits-title">
      <h2 id="fits-title" className="cp-fits-title">{tt("Upgrades que cabem")} <span className="num muted">{rows.length}</span></h2>
      <p className="muted">{tt("Custo já calculado para esta criatura, antes de outras cartas na legião.")}</p>
      {groups.map((g) => (
        <div key={g} className="cp-group">
          <h3><GameIcon type={g} size={18} /> {SLOT_LABEL[g] ?? g}</h3>
          <ul>
            {rows.filter((r) => r.u.upgrade === g).map(({ u, cost }) => (
              <li key={u.uid}>
                <Link to={`/card/upgrade/${u.uid}`}>{u.name}</Link>
                <span className="num">{cost}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/* As criaturas que podem receber este upgrade, com o custo dele em cada uma. */
function FitsUpgrade({ data }: { data: UpgradeData }) {
  const rows = catalog.creatures.flatMap((cd) => {
    const l = new Legion();
    l.addCreature(cd);
    const c = l.creatures[0];
    const u = new Upgrade(data);
    return l.canCreatureEquipUpgrade(c, u) ? [{ cd, cost: u.costForCreature(c, l) }] : [];
  });
  return (
    <section className="cp-fits" aria-labelledby="fits-title">
      <h2 id="fits-title" className="cp-fits-title">{tt("Criaturas que podem usar")} <span className="num muted">{rows.length}</span></h2>
      <p className="muted">{tt("Custo deste upgrade em cada uma.")}</p>
      {rows.length === 0 ? (
        <p className="empty-block">{tt("Nenhuma criatura atende às restrições sozinha; algumas exigem outra carta equipada antes.")}</p>
      ) : (
        <ul className="cp-list">
          {rows.map(({ cd, cost }) => (
            <li key={cd.uid}>
              <Link to={`/card/creature/${cd.uid}`}>{cd.name}</Link>
              <span className="muted">{cd.classtype}</span>
              <span className="num">{cost}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
