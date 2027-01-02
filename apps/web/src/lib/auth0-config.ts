export const AUTH0_DOMAIN = (process.env.NEXT_PUBLIC_AUTH0_DOMAIN || '').trim();
export const AUTH0_CLIENT_ID = (process.env.NEXT_PUBLIC_AUTH0_CLIENT_ID || '').trim();
export const AUTH0_AUDIENCE = (process.env.NEXT_PUBLIC_AUTH0_AUDIENCE || '').trim();

// Auth0 solo se activa si están las tres variables públicas.
// Sin ellas la app funciona exactamente igual con login clásico y cuenta demo.
export const AUTH0_ENABLED = Boolean(AUTH0_DOMAIN && AUTH0_CLIENT_ID && AUTH0_AUDIENCE);
