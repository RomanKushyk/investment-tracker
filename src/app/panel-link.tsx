import { useContext } from 'react';
import { createPath, NavLink, useLocation, useResolvedPath, type NavLinkProps } from 'react-router';

import { InSheet } from './in-sheet';

/** A panel or sheet route link. In the sheet, a tap on the route on screen keeps the place: the Back
 *  that spends the sheet's entry restores it, so a reset would jump there and back. */
export function PanelLink(props: NavLinkProps & { to: string }) {
  const sheet = useContext(InSheet);
  // NavLink's own test for a replace: the whole path, query and hash included.
  const here = createPath(useLocation());
  const there = createPath(useResolvedPath(props.to));
  return <NavLink {...props} preventScrollReset={sheet && here === there} />;
}
