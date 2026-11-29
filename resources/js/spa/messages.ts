import type { Locale } from './locale'

const en = {
    skipToMain: 'Skip to main content',
    navigation: 'Main navigation',
    menu: 'Menu',
    home: 'Home',
    language: 'Language',
    signedInAs: 'Signed in as {name}',
    login: 'Sign in',
    loggingIn: 'Signing in…',
    logout: 'Sign out',
    loggingOut: 'Signing out…',
    email: 'Email address',
    password: 'Password',
    newPassword: 'New password',
    confirmPassword: 'Confirm new password',
    forgotPassword: 'Forgot your password?',
    recovery: 'Recover your password',
    requestRecovery: 'Send reset link',
    requestingRecovery: 'Sending…',
    recoveryRequested:
        'If an account matches that address, you will receive a password reset link.',
    reset: 'Reset your password',
    savePassword: 'Set new password',
    savingPassword: 'Saving…',
    passwordReset: 'Your password has changed. Sign in with your new password.',
    returnToLogin: 'Back to sign in',
    emailInvalid: 'Enter a valid email address.',
    required: 'This field is required.',
    passwordInvalid: 'Enter a password that meets the length requirements.',
    passwordMismatch: 'Enter the same password in both fields.',
    invalidCredentials: 'Check your email address and password and try again.',
    invalidResetLink:
        'This reset link is invalid or has expired. Request a new link.',
    unauthenticated: 'Your session has ended. Sign in again.',
    forbidden: 'You do not have permission to access this page or action.',
    notFound: 'Page not found',
    validation: 'Check the highlighted fields and try again.',
    csrf: 'The security check expired. Try again.',
    network:
        'The server could not be reached. Check your connection and try again.',
    rateLimited: 'Too many attempts. Wait before trying again.',
    rateLimitedFor: 'Too many attempts. Try again in {seconds} s.',
    requestFailed: 'The request could not be completed. Try again.',
    sessionLoading: 'Checking your session…',
    sessionUnavailable: 'Your session could not be verified. Try again.',
    retry: 'Try again',
}

type Messages = Record<keyof typeof en, string>

const es: Messages = {
    skipToMain: 'Saltar al contenido principal',
    navigation: 'Navegación principal',
    menu: 'Menú',
    home: 'Inicio',
    language: 'Idioma',
    signedInAs: 'Sesión iniciada como {name}',
    login: 'Iniciar sesión',
    loggingIn: 'Iniciando sesión…',
    logout: 'Cerrar sesión',
    loggingOut: 'Cerrando sesión…',
    email: 'Correo electrónico',
    password: 'Contraseña',
    newPassword: 'Nueva contraseña',
    confirmPassword: 'Confirmar nueva contraseña',
    forgotPassword: '¿Has olvidado tu contraseña?',
    recovery: 'Recuperar la contraseña',
    requestRecovery: 'Enviar enlace de restablecimiento',
    requestingRecovery: 'Enviando…',
    recoveryRequested:
        'Si existe una cuenta con esa dirección, recibirás un enlace para restablecer la contraseña.',
    reset: 'Restablecer la contraseña',
    savePassword: 'Guardar nueva contraseña',
    savingPassword: 'Guardando…',
    passwordReset:
        'Tu contraseña ha cambiado. Inicia sesión con la nueva contraseña.',
    returnToLogin: 'Volver al inicio de sesión',
    emailInvalid: 'Introduce una dirección de correo electrónico válida.',
    required: 'Este campo es obligatorio.',
    passwordInvalid:
        'Introduce una contraseña que cumpla los requisitos de longitud.',
    passwordMismatch: 'Introduce la misma contraseña en ambos campos.',
    invalidCredentials:
        'Comprueba tu correo y tu contraseña y vuelve a intentarlo.',
    invalidResetLink:
        'Este enlace no es válido o ha caducado. Solicita uno nuevo.',
    unauthenticated: 'Tu sesión ha finalizado. Vuelve a iniciar sesión.',
    forbidden:
        'No tienes permiso para acceder a esta página o realizar esta acción.',
    notFound: 'Página no encontrada',
    validation: 'Revisa los campos resaltados y vuelve a intentarlo.',
    csrf: 'La verificación de seguridad ha caducado. Vuelve a intentarlo.',
    network:
        'No se pudo contactar con el servidor. Comprueba tu conexión y vuelve a intentarlo.',
    rateLimited: 'Demasiados intentos. Espera antes de volver a intentarlo.',
    rateLimitedFor: 'Demasiados intentos. Vuelve a intentarlo en {seconds} s.',
    requestFailed: 'No se pudo completar la solicitud. Vuelve a intentarlo.',
    sessionLoading: 'Comprobando la sesión…',
    sessionUnavailable: 'No se pudo verificar tu sesión. Vuelve a intentarlo.',
    retry: 'Volver a intentarlo',
}

const ca: Messages = {
    skipToMain: 'Ves al contingut principal',
    navigation: 'Navegació principal',
    menu: 'Menú',
    home: 'Inici',
    language: 'Idioma',
    signedInAs: 'Sessió iniciada com a {name}',
    login: 'Inicia la sessió',
    loggingIn: 'S’està iniciant la sessió…',
    logout: 'Tanca la sessió',
    loggingOut: 'S’està tancant la sessió…',
    email: 'Correu electrònic',
    password: 'Contrasenya',
    newPassword: 'Contrasenya nova',
    confirmPassword: 'Confirma la contrasenya nova',
    forgotPassword: 'Has oblidat la contrasenya?',
    recovery: 'Recupera la contrasenya',
    requestRecovery: 'Envia l’enllaç de restabliment',
    requestingRecovery: 'S’està enviant…',
    recoveryRequested:
        'Si hi ha un compte amb aquesta adreça, rebràs un enllaç per restablir la contrasenya.',
    reset: 'Restableix la contrasenya',
    savePassword: 'Desa la contrasenya nova',
    savingPassword: 'S’està desant…',
    passwordReset:
        'La contrasenya ha canviat. Inicia la sessió amb la contrasenya nova.',
    returnToLogin: 'Torna a l’inici de sessió',
    emailInvalid: 'Introdueix una adreça de correu electrònic vàlida.',
    required: 'Aquest camp és obligatori.',
    passwordInvalid:
        'Introdueix una contrasenya que compleixi els requisits de longitud.',
    passwordMismatch: 'Introdueix la mateixa contrasenya en tots dos camps.',
    invalidCredentials:
        'Comprova el correu i la contrasenya i torna-ho a provar.',
    invalidResetLink:
        'Aquest enllaç no és vàlid o ha caducat. Demana’n un de nou.',
    unauthenticated: 'La sessió ha finalitzat. Torna a iniciar la sessió.',
    forbidden:
        'No tens permís per accedir a aquesta pàgina o fer aquesta acció.',
    notFound: 'No s’ha trobat la pàgina',
    validation: 'Revisa els camps ressaltats i torna-ho a provar.',
    csrf: 'La verificació de seguretat ha caducat. Torna-ho a provar.',
    network:
        'No s’ha pogut contactar amb el servidor. Comprova la connexió i torna-ho a provar.',
    rateLimited: 'Massa intents. Espera abans de tornar-ho a provar.',
    rateLimitedFor: 'Massa intents. Torna-ho a provar d’aquí a {seconds} s.',
    requestFailed: 'No s’ha pogut completar la sol·licitud. Torna-ho a provar.',
    sessionLoading: 'S’està comprovant la sessió…',
    sessionUnavailable: 'No s’ha pogut verificar la sessió. Torna-ho a provar.',
    retry: 'Torna-ho a provar',
}

export type MessageKey = keyof Messages
export const messages = { es, ca, en } satisfies Record<Locale, Messages>
