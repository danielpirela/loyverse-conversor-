export const WORKFLOW_TUTORIAL_STEP_IDS = [
  "panel-ready",
  "daily-rate",
  "catalog-import",
  "find-incomplete",
  "save-usd-values",
  "category-margin",
  "review-catalog",
  "supervise-sync",
  "recover-safely",
] as const;

export type WorkflowTutorialStepId = (typeof WORKFLOW_TUTORIAL_STEP_IDS)[number];

export const WORKFLOW_TUTORIAL_TARGETS = [
  "workflow-overview",
  "daily-rate",
  "catalog",
  "catalog-import",
  "catalog-filter-toggle",
  "catalog-filters",
  "catalog-first-visible-row",
  "category-markup-open",
  "readiness-review",
  "sync-open",
  "stale-sync-warning",
] as const;

export type WorkflowTutorialTarget = (typeof WORKFLOW_TUTORIAL_TARGETS)[number];

export type WorkflowTutorialRequirement =
  | "Requerido"
  | "Requerido la primera vez; opcional después"
  | "Opcional"
  | "Seguridad condicional";

interface WorkflowTutorialSection {
  title: "Qué hacer" | "Qué revisar" | "Si algo sale mal";
  items: readonly string[];
}

export interface WorkflowTutorialStep {
  id: WorkflowTutorialStepId;
  title: string;
  requirement: WorkflowTutorialRequirement;
  sections: readonly [WorkflowTutorialSection, WorkflowTutorialSection, WorkflowTutorialSection];
  targets: readonly WorkflowTutorialTarget[];
  checklist?: readonly string[];
}

export const WORKFLOW_TUTORIAL_STEPS: readonly WorkflowTutorialStep[] = [
  {
    id: "panel-ready",
    title: "Antes de empezar: confirme que el panel cargó",
    requirement: "Requerido",
    targets: ["workflow-overview"],
    sections: [
      {
        title: "Qué hacer",
        items: [
          "Espere hasta ver las tres secciones numeradas del panel.",
          "Si el espacio de trabajo no está disponible, pulse Reintentar una sola vez.",
        ],
      },
      {
        title: "Qué revisar",
        items: [
          "Deben verse la tasa diaria, el catálogo y el registro de sincronización.",
          "Las claves del servidor nunca se ingresan en esta pantalla.",
        ],
      },
      {
        title: "Si algo sale mal",
        items: [
          "Anote el mensaje de error completo y solicite revisar Supabase y las variables del entorno.",
          "Un problema con el token de Loyverse puede aparecer recién al importar o sincronizar.",
        ],
      },
    ],
  },
  {
    id: "daily-rate",
    title: "Guarde la tasa BCV del día",
    requirement: "Requerido",
    targets: ["daily-rate"],
    sections: [
      {
        title: "Qué hacer",
        items: [
          "Ingrese la fecha, la tasa oficial del BCV y conserve BCV como fuente.",
          "Pulse Guardar tasa diaria.",
        ],
      },
      {
        title: "Qué revisar",
        items: [
          "El estado debe decir Tasa actual guardada.",
          "Ver una conversión en VES no significa que la tasa ya se guardó.",
        ],
      },
      {
        title: "Si algo sale mal",
        items: [
          "Use un número positivo con hasta 6 decimales y corrija el campo señalado.",
          "Nunca publique si aparece Cambios sin guardar o Se requiere una tasa.",
        ],
      },
    ],
  },
  {
    id: "catalog-import",
    title: "Importe o actualice el catálogo",
    requirement: "Requerido la primera vez; opcional después",
    targets: ["catalog-import", "catalog"],
    sections: [
      {
        title: "Qué hacer",
        items: [
          "Use Importar catálogo la primera vez.",
          "Después, use Actualizar desde Loyverse solo si cambiaron productos o variantes.",
        ],
      },
      {
        title: "Qué revisar",
        items: [
          "Compare la cantidad de variantes importadas y revise los costos y precios recibidos.",
          "La importación conserva los valores locales guardados y puede completar valores que antes faltaban.",
        ],
      },
      {
        title: "Si algo sale mal",
        items: [
          "No pulse dos veces. Espere y luego revise la conexión o el token de Loyverse.",
          "Importar nunca publica precios en Loyverse.",
        ],
      },
    ],
  },
  {
    id: "find-incomplete",
    title: "Encuentre registros incompletos o sin costo",
    requirement: "Requerido",
    targets: ["catalog-filter-toggle", "catalog"],
    sections: [
      {
        title: "Qué hacer",
        items: [
          "Use la búsqueda de producto y los filtros Sin precio, Sin costo y Sin guardar.",
          "Pulse Ver todos cuando haya más de 20 resultados.",
        ],
      },
      {
        title: "Qué revisar",
        items: [
          "Sin costo incluye valores vacíos y valores iguales a cero.",
          "Antes de publicar, tanto los incompletos como los registros sin costo deben llegar a cero, aunque otro resumen parezca listo.",
        ],
      },
      {
        title: "Si algo sale mal",
        items: [
          "Quite los otros filtros si no encuentra un producto.",
          "La búsqueda actual coincide solo con el nombre del producto, no con la variante ni la categoría.",
        ],
      },
    ],
  },
  {
    id: "save-usd-values",
    title: "Corrija y guarde los valores en USD",
    requirement: "Requerido",
    targets: ["catalog-first-visible-row", "catalog"],
    sections: [
      {
        title: "Qué hacer",
        items: [
          "Escriba costo y precio manualmente, o indique un margen individual y pulse Aplicar para calcular el precio como borrador.",
          "Si la fila queda completa y válida, el guardado automático la persistirá después de unos cinco segundos, también después de Aplicar. Guardar USD la guarda de inmediato y es la acción explícita más segura antes de continuar.",
        ],
      },
      {
        title: "Qué revisar",
        items: [
          "Confirme el aviso de guardado y el estado Listo para sincronizar.",
          "Aplicar calcula el borrador: pulse Guardar USD para guardarlo de inmediato o espere el aviso del guardado automático.",
        ],
      },
      {
        title: "Si algo sale mal",
        items: [
          "No invente un costo para eliminar la advertencia: el costo real debe ser positivo.",
          "Corrija los campos resaltados y vuelva a guardar.",
        ],
      },
    ],
  },
  {
    id: "category-margin",
    title: "Use el margen por categoría con protección",
    requirement: "Opcional",
    targets: ["category-markup-open", "catalog"],
    sections: [
      {
        title: "Qué hacer",
        items: [
          "Proteja primero las excepciones con el candado.",
          "Abra Margen por categoría, seleccione la categoría y el porcentaje, y revise los precios.",
        ],
      },
      {
        title: "Qué revisar",
        items: [
          "Compare precio actual y nuevo, subidas, bajadas, protegidos y registros sin costo.",
          "El PDF coincide exactamente con la vista previa y nunca aplica cambios.",
        ],
      },
      {
        title: "Si algo sale mal",
        items: [
          "Guarde primero las ediciones manuales pendientes y reduzca un margen fuera del rango permitido.",
          "Nunca confirme una cantidad de afectados que no esperaba.",
        ],
      },
    ],
  },
  {
    id: "review-catalog",
    title: "Revise el catálogo antes de publicar",
    requirement: "Requerido",
    targets: ["readiness-review"],
    sections: [
      {
        title: "Qué hacer",
        items: [
          "Revise los valores calculados en VES y el registro final de sincronización.",
          "El PDF del catálogo completo es opcional.",
        ],
      },
      {
        title: "Qué revisar",
        items: [
          "El PDF incluye todo el catálogo, no solo el filtro visible ni el límite de 20 filas.",
          "Compruebe si el documento advierte que incluye cambios locales sin guardar.",
        ],
      },
      {
        title: "Si algo sale mal",
        items: [
          "Si el navegador no descarga el PDF, los precios no cambian ni se guardan.",
          "Vuelva a revisar los requisitos del registro antes de publicar.",
        ],
      },
    ],
  },
  {
    id: "supervise-sync",
    title: "Confirme y supervise la sincronización",
    requirement: "Requerido",
    targets: ["sync-open", "readiness-review"],
    sections: [
      {
        title: "Qué hacer",
        items: [
          "Confirme tasa guardada, cero ediciones sin guardar, cero registros sin costo o incompletos y variantes pendientes.",
          "Abra la sincronización y verifique la tasa y la cantidad antes de confirmar.",
        ],
      },
      {
        title: "Qué revisar",
        items: [
          "Mantenga la página abierta y observe procesados, exitosos, fallidos y omitidos hasta que deje de indicar que está en curso.",
        ],
      },
      {
        title: "Si algo sale mal",
        items: [
          "No cierre ni recargue la página mientras la sincronización está activa.",
          "Lea cada resultado fallido antes de iniciar otra ejecución.",
        ],
      },
    ],
  },
  {
    id: "recover-safely",
    title: "Recupérese sin duplicar cambios",
    requirement: "Seguridad condicional",
    targets: ["stale-sync-warning"],
    sections: [
      {
        title: "Qué hacer",
        items: [
          "Si el resultado es incierto, revise primero el valor real en Loyverse.",
          "Vuelva a intentar solo después de confirmar que el cambio no se aplicó.",
        ],
      },
      {
        title: "Qué revisar",
        items: [
          "Si aparece una advertencia de interrupción, revise otras pestañas y dispositivos antes de actuar.",
          "El aviso puede representar cualquier ejecución todavía activa, no necesariamente una ejecución antigua.",
        ],
      },
      {
        title: "Si algo sale mal",
        items: [
          "Nunca pulse Abortar y liberar por reflejo.",
          "Confirme primero qué ocurrió en Loyverse y quién inició la ejecución.",
        ],
      },
    ],
    checklist: [
      "Tasa guardada",
      "filtros revisados",
      "USD guardado",
      "vista previa comprobada",
      "confirmación",
      "resultados",
    ],
  },
];

export function getWorkflowTutorialStepIndex(stepId: string): number {
  const index = WORKFLOW_TUTORIAL_STEPS.findIndex((step) => step.id === stepId);
  return index >= 0 ? index : 0;
}

export function getWorkflowTutorialStep(stepId: string): WorkflowTutorialStep {
  return WORKFLOW_TUTORIAL_STEPS[getWorkflowTutorialStepIndex(stepId)];
}

export function getBoundedWorkflowTutorialStepId(index: number): WorkflowTutorialStepId {
  const boundedIndex = Math.min(Math.max(Math.trunc(index), 0), WORKFLOW_TUTORIAL_STEPS.length - 1);
  return WORKFLOW_TUTORIAL_STEPS[boundedIndex].id;
}

export function getPreviousWorkflowTutorialStepId(
  stepId: WorkflowTutorialStepId,
): WorkflowTutorialStepId {
  return getBoundedWorkflowTutorialStepId(getWorkflowTutorialStepIndex(stepId) - 1);
}

export function getNextWorkflowTutorialStepId(
  stepId: WorkflowTutorialStepId,
): WorkflowTutorialStepId {
  return getBoundedWorkflowTutorialStepId(getWorkflowTutorialStepIndex(stepId) + 1);
}
