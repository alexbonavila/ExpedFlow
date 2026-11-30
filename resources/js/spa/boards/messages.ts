const en = {
    caseBoard: 'Case board',
    move: 'Move {name}',
    position: 'Position',
    destination: 'Destination status',
    hide: 'Hide {name}',
    reveal: 'Reveal {name}',
    showHidden: 'Show hidden cases ({count})',
    closeHidden: 'Close hidden cases ({count})',
}
type Messages = Record<keyof typeof en, string>
const es: Messages = {
    caseBoard: 'Tablero de expedientes',
    move: 'Mover {name}',
    position: 'Posición',
    destination: 'Estado de destino',
    hide: 'Ocultar {name}',
    reveal: 'Mostrar {name}',
    showHidden: 'Mostrar expedientes ocultos ({count})',
    closeHidden: 'Cerrar expedientes ocultos ({count})',
}
const ca: Messages = {
    caseBoard: 'Tauler d’expedients',
    move: 'Mou {name}',
    position: 'Posició',
    destination: 'Estat de destinació',
    hide: 'Amaga {name}',
    reveal: 'Mostra {name}',
    showHidden: 'Mostra els expedients ocults ({count})',
    closeHidden: 'Tanca els expedients ocults ({count})',
}
export const boardMessages = {
    en: { phaseO: en },
    es: { phaseO: es },
    ca: { phaseO: ca },
}
