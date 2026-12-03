export function Mark({ size = 28, light = false }: { size?: number; light?: boolean }) {
  // O ícone dos upgrades de dragão do jogo, recortado do fundo de pergaminho.
  return <img className="mark" src={light ? '/brand-dragon-light.png' : '/brand-dragon-dark.png'} width={size} height={size} alt="" aria-hidden />;
}
