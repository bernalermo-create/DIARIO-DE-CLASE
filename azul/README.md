# Diario de Clase 2.0 · Azul

Edición de la bitácora docente con las vistas Hoy, Tareas y Bitácora, registro
de grupos y clases, y borrador automático. Funciona con HTML, CSS y JavaScript
estáticos.

## GitHub Pages

GitHub Pages publica desde la raíz de `main`. Al integrar esta carpeta, la
edición Azul estará en [`/DIARIO-DE-CLASE/azul/`](https://bernalermo-create.github.io/DIARIO-DE-CLASE/azul/).
La edición anterior se abre desde la raíz del sitio. Para probar Azul en
local, abre `azul/index.html` o sirve la raíz del repositorio con un servidor
estático.

## Trasladar registros

1. Abre la edición que contiene tus registros y usa **Configuración →
   Exportar JSON**. Guarda las clases que tengas como borrador antes de exportar.
2. En Azul, abre **Configuración → Importar respaldo** y revisa el resumen antes
   de confirmar.
3. Verifica los grupos, las clases, el horario y los estudiantes. Los respaldos
   de la edición anterior en GitHub incluyen grupos, clases y horario. Si
   necesitas conservar también sus listas de estudiantes, mantén la edición
   anterior disponible y verifica esas listas antes de cambiar de edición.

Azul guarda los registros en el navegador con sus propias claves. Utiliza la
misma dirección y el mismo perfil para continuar el trabajo. Esta edición
funciona sin cuenta y guarda copias de seguridad en JSON. Conserva los
respaldos en un lugar privado si contienen datos de estudiantes.

## Pruebas

Desde la raíz del repositorio, ejecuta `node azul/pruebas/diario.test.cjs`.
Las pruebas usan registros ficticios.
