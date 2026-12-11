# snake-poda
Práctica Grupal UT5 &amp; UT6: Despliegue de Infraestructura Cloud, DNS y Bases de Datos
## Red y Seguridad (Luis)

- DNS y proxy inverso en Cloudflare: zona `modaldevj.com`, `snakepoda` (frontend) y `apisnake` (API en Vercel) con nube naranja.
- SSL/TLS en modo Full (Strict) y redirección automática de HTTP a HTTPS (Always Use HTTPS).
- WAF: regla que bloquea los métodos PUT, DELETE y TRACE hacia la API (responde 403).
- Rate limiting en login y registro: 10 peticiones cada 10 segundos por IP (responde 429).
- Se retiró la regla de Managed Challenge porque bloqueaba el preflight CORS y el inicio de sesión.
