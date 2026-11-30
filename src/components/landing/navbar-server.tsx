/**
 * Wrapper SERVEUR de la Navbar publique : charge la session réelle via
 * getSessionUser() (JWT + rechargement base) puis la transmet au composant
 * client `Navbar`. Toutes les pages publiques rendent
 * `<NavbarWithSession />` pour bénéficier de l'état authentifié dynamique.
 */
import { getSessionUser } from "@/lib/session";
import { Navbar } from "@/components/landing/navbar";

export async function NavbarWithSession() {
  const user = await getSessionUser();
  return <Navbar user={user} />;
}
