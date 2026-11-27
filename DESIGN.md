# SchemaFlow Design

## Visual Theme

A database workbench for developers and data architects. The diagram is the visual signature. Fine dotted graph paper, quiet blue-black chrome, SQL monospace and tinted table headers reveal the model at a glance. The reference prototypes inform the layout and the NXDLabs palette.

## Colors

Runtime tokens live in src/styles.css. Canvas uses #0B1120, text #F8FAFC, interactive surfaces draw from #1E293B, violet #8B5CF6 marks selection and primary actions, and turquoise #2DD4BF marks saved and valid states. Per-table accent colors distinguish tables independently of selection. Light mode remaps surface, ink and border tokens.

## Typography

Inter for interface text and JetBrains Mono for schema identifiers and SQL. Compact labels and tabular alignment keep dense database structures readable.

## Layout

Desktop uses explorer, canvas, and inspector columns with a SQL tray beneath the canvas. On small screens the two side panels open as drawers. A status bar provides live model and persistence information.

## Components

Native buttons and form fields share focus and error treatments. Native modal dialogs provide keyboard focus handling. Status text accompanies semantic colors. Reduced motion follows the operating-system preference.
