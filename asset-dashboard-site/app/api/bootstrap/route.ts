// Initial migration is complete. This route is permanently disabled.
export function POST(){return Response.json({error:'Initial migration completed'}, {status:410,headers:{'Cache-Control':'no-store'}});}
