import type { MouseEvent, ReactNode } from 'react';
import { useApp } from '../app-context';

type Props = { hash: string; children: ReactNode; className?: string };

/** An in-app link. It goes through the app's navigation, so unsaved changes are asked about first. */
export const Link = ({ hash, children, className }: Props) => {
  const { navigate } = useApp();
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    navigate(hash);
  };
  return (
    <a href={hash} onClick={onClick} className={className}>
      {children}
    </a>
  );
};
