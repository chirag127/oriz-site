// The staging entry supplies the reviewed exact host map; never trust forwarded hosts.
export function legacyHostWorker(hostRedirects) {
  const mounts = new Map(Object.entries(hostRedirects));
  return {
    fetch(request) {
      const source = new URL(request.url);
      const prefix = mounts.get(source.host);
      if (prefix === undefined) return new Response('Not found', { status: 404 });
      const destination = new URL('https://oriz.in');
      destination.pathname = `/${prefix}${source.pathname}`;
      destination.search = source.search;
      return Response.redirect(destination.href, 301);
    },
  };
}
