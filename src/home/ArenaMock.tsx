/* Miniatura da Arena para a Home: a mesa em tela cheia e o combate por cima. Só ilustração. */
import { tt } from '../i18n/t';
const art = (uid: number) => ({ backgroundImage: tt("url(/cards/c-{0}.webp)", uid) });

export function ArenaMock() {
  return (
    <div className="am" aria-hidden>
      <div className="am-win">
        <div className="am-bar">
          <b>{tt("ARENA")}</b><span>{tt("Rodada 3")}</span>
          <i>{tt("Planejamento")}</i><i>{tt("Ativação")}</i><i className="on">{tt("Combate")}</i>
        </div>
        <div className="am-main">
          <div className="am-rail me">
            {['silver-dragon', 'sun-elf-wizard', 'harpy'].map((a, i) => (
              <div key={a} className="am-chip"><img src={`/avatars/${a}.webp`} alt="" /><span><em style={{ width: `${[33, 100, 66][i]}%` }} /></span></div>
            ))}
          </div>
          <div className="am-board">
            <img className="am-base ai big" src="/avatars/red-dracolich.webp" alt="" style={{ left: '44%', top: '18%' }} />
            <img className="am-base ai" src="/avatars/mind-flayer.webp" alt="" style={{ left: '16%', top: '30%' }} />
            <img className="am-base ai" src="/avatars/wyvern.webp" alt="" style={{ left: '72%', top: '26%' }} />
            <span className="am-arc" />
            <img className="am-base me big am-mover" src="/avatars/silver-dragon.webp" alt="" />
            <img className="am-base me" src="/avatars/sun-elf-wizard.webp" alt="" style={{ left: '20%', top: '78%' }} />
            <img className="am-base me" src="/avatars/harpy.webp" alt="" style={{ left: '74%', top: '80%' }} />
          </div>
          <div className="am-rail ai">
            <div className="am-panel"><span /><span /><span /></div>
            {['red-dracolich', 'mind-flayer', 'wyvern'].map((a) => (
              <div key={a} className="am-chip"><img src={`/avatars/${a}.webp`} alt="" /><span><em /></span></div>
            ))}
          </div>
        </div>
      </div>
      <div className="am-fight">
        <p className="am-banner">{tt("Vez da IA atacar")}</p>
        <div className="am-vs">
          <div className="am-art ai" style={art(2902)} />
          <div className="am-el"><img src="/icons/fire.png" alt="" /><b>{tt("Fire Breath")}</b></div>
          <div className="am-art me" style={art(2102)}><strong className="am-pop">-3</strong></div>
        </div>
        <div className="am-dice">
          <span className="am-die"><img src="/icons/hit.png" alt="" /></span>
          <span className="am-die crit"><img src="/icons/critical.png" alt="" /></span>
          <span className="am-die crit"><img src="/icons/critical.png" alt="" /></span>
          <span className="am-die def"><img src="/icons/dodge.png" alt="" /></span>
        </div>
      </div>
    </div>
  );
}
