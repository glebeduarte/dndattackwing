// Envolve o react-router para que os caminhos internos (em português) virem os do idioma do site.
import { forwardRef } from 'react';
import {
  Link as RLink,
  NavLink as RNavLink,
  Navigate as RNavigate,
  useLocation as rUseLocation,
  useNavigate as rUseNavigate,
  type LinkProps,
  type NavLinkProps,
  type NavigateProps,
  type NavigateOptions,
  type To,
} from 'react-router-dom';
import { internalPath, routePath } from '../i18n/t';

export { Route, Routes, useParams, useSearchParams } from 'react-router-dom';

function mapTo(to: To): To {
  return typeof to === 'string' ? routePath(to) : { ...to, pathname: to.pathname ? routePath(to.pathname) : to.pathname };
}

export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link({ to, ...rest }, ref) {
  return <RLink ref={ref} to={mapTo(to)} {...rest} />;
});

export const NavLink = forwardRef<HTMLAnchorElement, NavLinkProps>(function NavLink({ to, ...rest }, ref) {
  return <RNavLink ref={ref} to={mapTo(to)} {...rest} />;
});

export function Navigate({ to, ...rest }: NavigateProps) {
  return <RNavigate to={mapTo(to)} {...rest} />;
}

export function useNavigate() {
  const nav = rUseNavigate();
  return (to: To | number, opts?: NavigateOptions) => (typeof to === 'number' ? nav(to) : nav(mapTo(to), opts));
}

/** Local atual, com o caminho em português (o mesmo que as páginas comparam). */
export function useLocation() {
  const loc = rUseLocation();
  return { ...loc, pathname: internalPath(loc.pathname) };
}
