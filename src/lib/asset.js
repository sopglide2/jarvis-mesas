// Ruta a un archivo de public/ que respeta la base de GitHub Pages (/jarvis-mesas/).
export const asset = (ruta) => import.meta.env.BASE_URL + ruta.replace(/^\//, '')
