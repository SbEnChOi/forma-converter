import wingWhite from '../assets/wing-solid-white.png';

export function FormaMark({ small = false }: { small?: boolean }) {
  return <img className={small ? 'forma-mark small' : 'forma-mark'} src={wingWhite} alt="" aria-hidden="true" draggable={false} />;
}
