const en = {
    taskBoard: 'Task board',
    taskDetail: 'Task details',
    createTask: 'Create task',
    editTask: 'Edit task',
    description: 'Description',
    chooseStatus: 'Choose a status',
    date: 'Scheduled date',
    time: 'Scheduled time',
    allDay: 'All day',
    observedStatuses:
        'The full status catalog is unavailable for this account.',
    verifyCreation:
        'Check whether the task was created before submitting another task.',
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
    taskBoard: 'Tablero de tareas',
    taskDetail: 'Detalle de la tarea',
    createTask: 'Crear tarea',
    editTask: 'Editar tarea',
    description: 'Descripción',
    chooseStatus: 'Selecciona un estado',
    date: 'Fecha programada',
    time: 'Hora programada',
    allDay: 'Todo el día',
    observedStatuses:
        'El catálogo completo de estados no está disponible para esta cuenta.',
    verifyCreation: 'Comprueba si la tarea se creó antes de enviar otra.',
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
    taskBoard: 'Tauler de tasques',
    taskDetail: 'Detall de la tasca',
    createTask: 'Crea una tasca',
    editTask: 'Edita la tasca',
    description: 'Descripció',
    chooseStatus: 'Tria un estat',
    date: 'Data programada',
    time: 'Hora programada',
    allDay: 'Tot el dia',
    observedStatuses:
        'El catàleg complet d’estats no està disponible per a aquest compte.',
    verifyCreation:
        'Comprova si s’ha creat la tasca abans d’enviar-ne una altra.',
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
