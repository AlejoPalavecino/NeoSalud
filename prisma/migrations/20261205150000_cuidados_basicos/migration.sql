-- El nivel CE se describe como en la maqueta (data.js) y como lo nombra el servicio: «Cuidados básicos».
-- Solo si todavía tiene la descripción inicial (igual al nombre): no pisa un cambio hecho desde Configuración.
UPDATE "sectors" SET "description" = 'Cuidados básicos' WHERE "id" = 'CE' AND "description" = 'Cuidados especiales';
