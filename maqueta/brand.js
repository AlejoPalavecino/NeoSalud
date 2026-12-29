// Identidad de la institución (docs/15 PED-49): nombre y logo que salen en los documentos hasta que
// Jefatura cargue otros en Configuración. El logo es el del Excel de indicaciones que mandó el servicio.
(function (global) {
  const PNG =
    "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";
  global.NEOSALUD_BRAND = {
    name: "Hospital Español de Mendoza · Servicio de Neonatología",
    // Nombre de ejemplo anterior: los estados guardados que lo conservan pasan al del hospital.
    OLD_NAME: "Clínica Materno-Infantil · Servicio de Neonatología",
    logo: { src: `data:image/png;base64,${PNG}`, width: 216, height: 152 }
  };
})(window);
