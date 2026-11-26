/**
 * A pairing link for a regional relay opens on the app's copy beside it once that copy answers with
 * this build, while this host is still sending the bundle; not once the app took the offer off the
 * address (src/lib/relay/boot.ts), which means it started pairing here.
 *
 * Its own module, taken by src/theme-bootstrap.ts alone: Herdgate's fork (src/lib/fork.ts) has no regional relay, and
 * scripts/theme-bootstrap-build.ts leaves this module out of the fork's boot script, so that script holds none of the
 * regional table and this page never calls another origin.
 */
import { regionalAppReady, regionalAppUrl } from "../shared/relay-regions.ts";

const regional = regionalAppUrl(window.location, "Capacitor" in window);
if (regional !== null) {
  const offer = window.location.hash;
  void regionalAppReady(new URL(regional).origin).then((ready) => {
    if (ready && window.location.hash === offer) window.location.replace(regional);
  });
}
