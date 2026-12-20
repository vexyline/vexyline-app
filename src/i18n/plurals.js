/**
 * PLURAL FORMS (round 159 — "make it look and behave correctly"): "1 host(s) linked" read badly in 70 places.
 * For a language whose translation would otherwise say "(s)", t() picks the form of the count here — by the
 * language's own rules (plural.js) — before the plain translation. A language without an entry keeps its
 * translation (Russian, Polish, Japanese… already say counts without plural endings: "Участников: 5").
 *   { v: the count's {{name}}, one, other, few?, many? }   — or two counts: { text, parts: { a: {…}, b: {…} } }
 * Generated from the "(s)" texts and corrected by hand (agreement: "1 project stays yours — its files…").
 */
export const PLURALS = {
 "en": {
  "devices.linkedToHosts": {
   "v": "n",
   "one": "Linked to {{n}} host",
   "other": "Linked to {{n}} hosts"
  },
  "info.k.accessOnly": {
   "v": "n",
   "one": "{{n}} chosen assistant",
   "other": "{{n}} chosen assistants"
  },
  "info.k.dataKeys": {
   "v": "n",
   "one": "{{n}} saved key, {{s}} shared with assistants",
   "other": "{{n}} saved keys, {{s}} shared with assistants"
  },
  "info.k.drawn": {
   "v": "n",
   "one": "{{n}} stroke{{m}}",
   "other": "{{n}} strokes{{m}}"
  },
  "info.k.files": {
   "v": "n",
   "one": "{{n}} file · {{size}}",
   "other": "{{n}} files · {{size}}"
  },
  "info.k.generatedFrom": {
   "v": "n",
   "one": "Generated from {{n}} reference photo",
   "other": "Generated from {{n}} reference photos"
  },
  "info.k.links": {
   "v": "n",
   "one": "{{n}} link",
   "other": "{{n}} links"
  },
  "info.k.model3dAnimations": {
   "v": "n",
   "one": "{{n}} animation",
   "other": "{{n}} animations"
  },
  "info.k.model3dMaterials": {
   "v": "n",
   "one": "{{n}} material",
   "other": "{{n}} materials"
  },
  "info.k.model3dScene": {
   "v": "n",
   "one": "Built from {{n}} shape{{script}}",
   "other": "Built from {{n}} shapes{{script}}"
  },
  "info.k.model3dTextures": {
   "v": "n",
   "one": "{{n}} texture",
   "other": "{{n}} textures"
  },
  "info.k.sections": {
   "v": "n",
   "one": "{{n}} section",
   "other": "{{n}} sections"
  },
  "info.k.steps": {
   "v": "n",
   "one": "{{n}} step",
   "other": "{{n}} steps"
  },
  "info.referencesFromChat": {
   "v": "n",
   "one": "{{n}} photo from the conversation",
   "other": "{{n}} photos from the conversation"
  },
  "info.sync.files": {
   "v": "n",
   "one": "{{n}} project file",
   "other": "{{n}} project files"
  },
  "notebook.actions.photosToChat": {
   "v": "n",
   "one": "Send {{n}} photo to a conversation…",
   "other": "Send {{n}} photos to a conversation…"
  },
  "notebook.actions.photosToProject": {
   "v": "n",
   "one": "Copy {{n}} photo to a project…",
   "other": "Copy {{n}} photos to a project…"
  },
  "notebook.actions.photosZip": {
   "v": "n",
   "one": "Export {{n}} photo as ZIP (with captions)…",
   "other": "Export {{n}} photos as ZIP (with captions)…"
  },
  "notebook.actions.savePhotos": {
   "v": "n",
   "one": "Save {{n}} photo to gallery",
   "other": "Save {{n}} photos to gallery"
  },
  "notebook.photos.copied": {
   "v": "n",
   "one": "{{n}} photo copied to {{p}} / images",
   "other": "{{n}} photos copied to {{p}} / images"
  },
  "notebook.toServer.skipped": {
   "v": "n",
   "one": "{{n}} project stays yours — its files are not shared yet",
   "other": "{{n}} projects stay yours — their files are not shared yet"
  },
  "notebook.ui.jobsScreen.chunksPassageS": {
   "v": "chunks",
   "one": " — {{chunks}} passage",
   "other": " — {{chunks}} passages"
  },
  "notebook.ui.jobsScreen.pagesPageS": {
   "v": "pages",
   "one": " — {{pages}} page",
   "other": " — {{pages}} pages"
  },
  "notebook.ui.workflowPanels.filesChanged": {
   "v": "n",
   "one": "{{n}} file changed",
   "other": "{{n}} files changed"
  },
  "notify.imported": {
   "v": "n",
   "one": "Importing {{n}} item",
   "other": "Importing {{n}} items"
  },
  "notify.importedFiles": {
   "v": "n",
   "one": "{{n}} file",
   "other": "{{n}} files"
  },
  "notify.importedWorkflows": {
   "v": "n",
   "one": "{{n}} workflow",
   "other": "{{n}} workflows"
  },
  "notify.importedWorkspaces": {
   "v": "n",
   "one": "{{n}} workspace",
   "other": "{{n}} workspaces"
  },
  "people.mute.days": {
   "v": "n",
   "one": "{{n}} day",
   "other": "{{n}} days"
  },
  "people.mute.hours": {
   "v": "n",
   "one": "{{n}} hour",
   "other": "{{n}} hours"
  },
  "people.mute.months": {
   "v": "n",
   "one": "{{n}} month",
   "other": "{{n}} months"
  },
  "people.mute.weeks": {
   "v": "n",
   "one": "{{n}} week",
   "other": "{{n}} weeks"
  },
  "plans.f.servers": {
   "v": "n",
   "one": "Own {{n}} server",
   "other": "Own {{n}} servers"
  },
  "profile.onHosts": {
   "v": "n",
   "one": "Synced with {{n}} host",
   "other": "Synced with {{n}} hosts"
  },
  "profile.serversThere": {
   "v": "n",
   "one": "{{n}} server there",
   "other": "{{n}} servers there"
  },
  "projects.pasteSaved": {
   "v": "n",
   "one": "{{n}} variable saved, sealed on the host — Deploy again to use it",
   "other": "{{n}} variables saved, sealed on the host — Deploy again to use them"
  },
  "room.actions.syncDone": {
   "v": "n",
   "one": "In sync with {{name}} — {{n}} message sent",
   "other": "In sync with {{name}} — {{n}} messages sent"
  },
  "room.attach.pages": {
   "v": "n",
   "one": "{{n}} page",
   "other": "{{n}} pages"
  },
  "room.hostStep.delegate": {
   "v": "n",
   "one": "Asked {{n}} helper",
   "other": "Asked {{n}} helpers"
  },
  "room.info.messagesN": {
   "v": "n",
   "one": "{{n}} message",
   "other": "{{n}} messages"
  },
  "room.message.deleteFiles": {
   "v": "n",
   "one": "Also delete its file from the Library ({{n}})",
   "other": "Also delete its files from the Library ({{n}})"
  },
  "room.posts.entries": {
   "v": "n",
   "one": "{{n}} attachment",
   "other": "{{n}} attachments"
  },
  "room.trace.lookup": {
   "v": "hits",
   "one": "Looked things up · {{hits}} passage",
   "other": "Looked things up · {{hits}} passages"
  },
  "room.trace.vision": {
   "v": "v0",
   "one": "Looked at {{v0}} photo",
   "other": "Looked at {{v0}} photos"
  },
  "server.account.ownsServers": {
   "v": "n",
   "one": "You own {{n}} server: delete it or give it to someone first.",
   "other": "You own {{n}} servers: delete them or give them to someone first."
  },
  "server.billing.serverLimit": {
   "v": "n",
   "one": "Your plan lets you own {{n}} server here. Upgrade to make more, or delete one.",
   "other": "Your plan lets you own {{n}} servers here. Upgrade to make more, or delete one."
  },
  "servers.assistants.someFolders": {
   "v": "n",
   "one": "{{n}} folder of the Library",
   "other": "{{n}} folders of the Library"
  },
  "servers.join.members": {
   "v": "n",
   "one": "{{n}} member",
   "other": "{{n}} members"
  },
  "servers.join.ready": {
   "v": "n",
   "one": "#{{handle}} · {{name}} — {{n}} member. Join?",
   "other": "#{{handle}} · {{name}} — {{n}} members. Join?"
  },
  "servers.notebookOn": {
   "v": "n",
   "one": "Library syncing — {{n}} item sent",
   "other": "Library syncing — {{n}} items sent"
  },
  "servers.people.count": {
   "v": "n",
   "one": "{{n}} member",
   "other": "{{n}} members"
  },
  "servers.roles.permCount": {
   "v": "n",
   "one": "{{n}} permission",
   "other": "{{n}} permissions"
  },
  "servers.spaceSheet.rooms": {
   "v": "n",
   "one": "{{n}} room",
   "other": "{{n}} rooms"
  },
  "servers.sync.someFolders": {
   "v": "n",
   "one": "{{n}} folder",
   "other": "{{n}} folders"
  },
  "settings.embed.done": {
   "v": "n",
   "one": "{{n}} document embedded.",
   "other": "{{n}} documents embedded."
  },
  "settings.nav.hostsCount": {
   "v": "n",
   "one": "{{n}} host linked · sync and servers",
   "other": "{{n}} hosts linked · sync and servers"
  },
  "settings.nav.mcpCount": {
   "v": "n",
   "one": "{{n}} server · tools for assistants",
   "other": "{{n}} servers · tools for assistants"
  },
  "steps.copyImagesToProject": {
   "v": "n",
   "one": "Copying {{n}} picture to a project",
   "other": "Copying {{n}} pictures to a project"
  },
  "steps.editingADocumentChangeS": {
   "v": "p1",
   "one": "Editing a document ({{p1}} change)",
   "other": "Editing a document ({{p1}} changes)"
  },
  "steps.generatingImageFrom": {
   "v": "n",
   "one": "Making a picture from {{n}} reference",
   "other": "Making a picture from {{n}} references"
  },
  "steps.lookingAtPhotos": {
   "v": "n",
   "one": "Looking at {{n}} photo",
   "other": "Looking at {{n}} photos"
  },
  "steps.savingWebImages": {
   "v": "n",
   "one": "Bringing {{n}} image from the web",
   "other": "Bringing {{n}} images from the web"
  },
  "steps.sendingFiles": {
   "v": "n",
   "one": "Bringing {{n}} file to the chat",
   "other": "Bringing {{n}} files to the chat"
  },
  "steps.sendingToMachine": {
   "v": "n",
   "one": "Copying {{n}} image to the machine",
   "other": "Copying {{n}} images to the machine"
  },
  "steps.settingReview": {
   "v": "n",
   "one": "Marking {{n}} photo as {{state}}",
   "other": "Marking {{n}} photos as {{state}}"
  },
  "steps.showingPhotos": {
   "v": "n",
   "one": "Showing {{n}} photo",
   "other": "Showing {{n}} photos"
  },
  "steps.viewingImages": {
   "v": "n",
   "one": "Looking at {{n}} photo",
   "other": "Looking at {{n}} photos"
  },
  "servers.roles.roleRow": {
   "text": "{{a}} · {{b}}",
   "parts": {
    "a": {
     "v": "perms",
     "one": "{{perms}} permission",
     "other": "{{perms}} permissions"
    },
    "b": {
     "v": "n",
     "one": "{{n}} member",
     "other": "{{n}} members"
    }
   }
  },
  "history.merge.done": {
   "v": "n",
   "one": "Merged — {{n}} file changed in the live project.",
   "other": "Merged — {{n}} files changed in the live project."
  },
  "history.restore.done": {
   "v": "n",
   "one": "Brought back — {{n}} file changed.",
   "other": "Brought back — {{n}} files changed."
  },
  "history.branch.body": {
   "v": "n",
   "one": "Changed apart from the live project — {{n}} change since it started. The live app stays as it is until the branch is merged.",
   "other": "Changed apart from the live project — {{n}} changes since it started. The live app stays as it is until the branch is merged."
  },
  "history.row.steps": {
   "v": "n",
   "one": "{{n}} step",
   "other": "{{n}} steps"
  },
  "history.row.branches": {
   "v": "n",
   "one": "{{n}} branch",
   "other": "{{n}} branches"
  },
  "history.undo.done": {
   "v": "n",
   "one": "Taken back — {{n}} file changed.",
   "other": "Taken back — {{n}} files changed."
  }
 },
 "es": {
  "devices.linkedToHosts": {
   "v": "n",
   "one": "Vinculado a {{n}} host",
   "other": "Vinculado a {{n}} hosts"
  },
  "info.k.accessOnly": {
   "v": "n",
   "one": "{{n}} asistente elegido",
   "other": "{{n}} asistentes elegidos"
  },
  "info.k.dataKeys": {
   "v": "n",
   "one": "{{n}} clave guardada · compartidas con asistentes: {{s}}",
   "other": "{{n}} claves guardadas · compartidas con asistentes: {{s}}"
  },
  "info.k.drawn": {
   "v": "n",
   "one": "{{n}} trazo{{m}}",
   "other": "{{n}} trazos{{m}}"
  },
  "info.k.files": {
   "v": "n",
   "one": "{{n}} archivo · {{size}}",
   "other": "{{n}} archivos · {{size}}"
  },
  "info.k.generatedFrom": {
   "v": "n",
   "one": "Generada a partir de {{n}} foto de referencia",
   "other": "Generada a partir de {{n}} fotos de referencia"
  },
  "info.k.links": {
   "v": "n",
   "one": "{{n}} enlace",
   "other": "{{n}} enlaces"
  },
  "info.k.model3dAnimations": {
   "v": "n",
   "one": "{{n}} animación",
   "other": "{{n}} animaciones"
  },
  "info.k.model3dMaterials": {
   "v": "n",
   "one": "{{n}} material",
   "other": "{{n}} materiales"
  },
  "info.k.model3dScene": {
   "v": "n",
   "one": "Hecho con {{n}} forma{{script}}",
   "other": "Hecho con {{n}} formas{{script}}"
  },
  "info.k.model3dTextures": {
   "v": "n",
   "one": "{{n}} textura",
   "other": "{{n}} texturas"
  },
  "info.k.sections": {
   "v": "n",
   "one": "{{n}} sección",
   "other": "{{n}} secciones"
  },
  "info.k.steps": {
   "v": "n",
   "one": "{{n}} paso",
   "other": "{{n}} pasos"
  },
  "info.referencesFromChat": {
   "v": "n",
   "one": "{{n}} foto de la conversación",
   "other": "{{n}} fotos de la conversación"
  },
  "info.sync.files": {
   "v": "n",
   "one": "{{n}} archivo del proyecto",
   "other": "{{n}} archivos del proyecto"
  },
  "notebook.actions.photosToChat": {
   "v": "n",
   "one": "Enviar {{n}} foto a una conversación…",
   "other": "Enviar {{n}} fotos a una conversación…"
  },
  "notebook.actions.photosToProject": {
   "v": "n",
   "one": "Copiar {{n}} foto a un proyecto…",
   "other": "Copiar {{n}} fotos a un proyecto…"
  },
  "notebook.actions.photosZip": {
   "v": "n",
   "one": "Exportar {{n}} foto como ZIP (con descripciones)…",
   "other": "Exportar {{n}} fotos como ZIP (con descripciones)…"
  },
  "notebook.actions.savePhotos": {
   "v": "n",
   "one": "Guardar {{n}} foto en la galería",
   "other": "Guardar {{n}} fotos en la galería"
  },
  "notebook.photos.copied": {
   "v": "n",
   "one": "{{n}} foto copiada a {{p}} / images",
   "other": "{{n}} fotos copiadas a {{p}} / images"
  },
  "notebook.toServer.skipped": {
   "v": "n",
   "one": "{{n}} proyecto sigue siendo tuyo: sus archivos aún no se comparten",
   "other": "{{n}} proyectos siguen siendo tuyos: sus archivos aún no se comparten"
  },
  "notebook.ui.jobsScreen.chunksPassageS": {
   "v": "chunks",
   "one": " — {{chunks}} fragmento",
   "other": " — {{chunks}} fragmentos"
  },
  "notebook.ui.jobsScreen.pagesPageS": {
   "v": "pages",
   "one": " — {{pages}} página",
   "other": " — {{pages}} páginas"
  },
  "notebook.ui.workflowPanels.filesChanged": {
   "v": "n",
   "one": "{{n}} archivo cambiado",
   "other": "{{n}} archivos cambiados"
  },
  "notify.imported": {
   "v": "n",
   "one": "Importando {{n}} elemento",
   "other": "Importando {{n}} elementos"
  },
  "notify.importedFiles": {
   "v": "n",
   "one": "{{n}} archivo",
   "other": "{{n}} archivos"
  },
  "notify.importedWorkflows": {
   "v": "n",
   "one": "{{n}} flujo de trabajo",
   "other": "{{n}} flujos de trabajo"
  },
  "notify.importedWorkspaces": {
   "v": "n",
   "one": "{{n}} espacio de trabajo",
   "other": "{{n}} espacios de trabajo"
  },
  "people.mute.days": {
   "v": "n",
   "one": "{{n}} día",
   "other": "{{n}} días"
  },
  "people.mute.hours": {
   "v": "n",
   "one": "{{n}} hora",
   "other": "{{n}} horas"
  },
  "people.mute.months": {
   "v": "n",
   "one": "{{n}} mes",
   "other": "{{n}} meses"
  },
  "people.mute.weeks": {
   "v": "n",
   "one": "{{n}} semana",
   "other": "{{n}} semanas"
  },
  "plans.f.servers": {
   "v": "n",
   "one": "Ten {{n}} servidor propio",
   "other": "Ten {{n}} servidores propios"
  },
  "profile.onHosts": {
   "v": "n",
   "one": "Sincronizado con {{n}} host",
   "other": "Sincronizado con {{n}} hosts"
  },
  "profile.serversThere": {
   "v": "n",
   "one": "{{n}} servidor ahí",
   "other": "{{n}} servidores ahí"
  },
  "projects.pasteSaved": {
   "v": "n",
   "one": "{{n}} variable guardada, sellada en el host: vuelve a desplegar para usarla",
   "other": "{{n}} variables guardadas, selladas en el host: vuelve a desplegar para usarlas"
  },
  "room.actions.syncDone": {
   "v": "n",
   "one": "Sincronizada con {{name}}: {{n}} mensaje enviado",
   "other": "Sincronizada con {{name}}: {{n}} mensajes enviados"
  },
  "room.attach.pages": {
   "v": "n",
   "one": "{{n}} página",
   "other": "{{n}} páginas"
  },
  "room.hostStep.delegate": {
   "v": "n",
   "one": "Pidió ayuda a {{n}} ayudante",
   "other": "Pidió ayuda a {{n}} ayudantes"
  },
  "room.info.messagesN": {
   "v": "n",
   "one": "{{n}} mensaje",
   "other": "{{n}} mensajes"
  },
  "room.message.deleteFiles": {
   "v": "n",
   "one": "Borrar también su archivo de la Biblioteca ({{n}})",
   "other": "Borrar también sus archivos de la Biblioteca ({{n}})"
  },
  "room.posts.entries": {
   "v": "n",
   "one": "{{n}} adjunto",
   "other": "{{n}} adjuntos"
  },
  "room.trace.lookup": {
   "v": "hits",
   "one": "Consultó información · {{hits}} pasaje",
   "other": "Consultó información · {{hits}} pasajes"
  },
  "room.trace.vision": {
   "v": "v0",
   "one": "Miró {{v0}} foto",
   "other": "Miró {{v0}} fotos"
  },
  "server.account.ownsServers": {
   "v": "n",
   "one": "Eres dueño de {{n}} servidor: primero elimínalo o dáselo a alguien.",
   "other": "Eres dueño de {{n}} servidores: primero elimínalos o dáselos a alguien."
  },
  "server.billing.serverLimit": {
   "v": "n",
   "one": "Tu plan te permite tener {{n}} servidor aquí. Mejora el plan para crear más o elimina uno.",
   "other": "Tu plan te permite tener {{n}} servidores aquí. Mejora el plan para crear más o elimina uno."
  },
  "servers.assistants.someFolders": {
   "v": "n",
   "one": "{{n}} carpeta de la Biblioteca",
   "other": "{{n}} carpetas de la Biblioteca"
  },
  "servers.join.members": {
   "v": "n",
   "one": "{{n}} miembro",
   "other": "{{n}} miembros"
  },
  "servers.join.ready": {
   "v": "n",
   "one": "#{{handle}} · {{name}}: {{n}} miembro. ¿Unirse?",
   "other": "#{{handle}} · {{name}}: {{n}} miembros. ¿Unirse?"
  },
  "servers.notebookOn": {
   "v": "n",
   "one": "Biblioteca sincronizándose: {{n}} elemento enviado",
   "other": "Biblioteca sincronizándose: {{n}} elementos enviados"
  },
  "servers.people.count": {
   "v": "n",
   "one": "{{n}} miembro",
   "other": "{{n}} miembros"
  },
  "servers.roles.permCount": {
   "v": "n",
   "one": "{{n}} permiso",
   "other": "{{n}} permisos"
  },
  "servers.spaceSheet.rooms": {
   "v": "n",
   "one": "{{n}} sala",
   "other": "{{n}} salas"
  },
  "servers.sync.someFolders": {
   "v": "n",
   "one": "{{n}} carpeta",
   "other": "{{n}} carpetas"
  },
  "settings.embed.done": {
   "v": "n",
   "one": "{{n}} documento procesado.",
   "other": "{{n}} documentos procesados."
  },
  "settings.nav.hostsCount": {
   "v": "n",
   "one": "{{n}} host vinculado · sincronización y servidores",
   "other": "{{n}} hosts vinculados · sincronización y servidores"
  },
  "settings.nav.mcpCount": {
   "v": "n",
   "one": "{{n}} servidor · herramientas para asistentes",
   "other": "{{n}} servidores · herramientas para asistentes"
  },
  "steps.copyImagesToProject": {
   "v": "n",
   "one": "Copiando {{n}} imagen a un proyecto",
   "other": "Copiando {{n}} imágenes a un proyecto"
  },
  "steps.editingADocumentChangeS": {
   "v": "p1",
   "one": "Editando un documento ({{p1}} cambio)",
   "other": "Editando un documento ({{p1}} cambios)"
  },
  "steps.generatingImageFrom": {
   "v": "n",
   "one": "Creando una imagen a partir de {{n}} referencia",
   "other": "Creando una imagen a partir de {{n}} referencias"
  },
  "steps.lookingAtPhotos": {
   "v": "n",
   "one": "Mirando {{n}} foto",
   "other": "Mirando {{n}} fotos"
  },
  "steps.savingWebImages": {
   "v": "n",
   "one": "Trayendo {{n}} imagen de la web",
   "other": "Trayendo {{n}} imágenes de la web"
  },
  "steps.sendingFiles": {
   "v": "n",
   "one": "Trayendo {{n}} archivo al chat",
   "other": "Trayendo {{n}} archivos al chat"
  },
  "steps.sendingToMachine": {
   "v": "n",
   "one": "Copiando {{n}} imagen a la máquina",
   "other": "Copiando {{n}} imágenes a la máquina"
  },
  "steps.settingReview": {
   "v": "n",
   "one": "Marcando {{n}} foto como {{state}}",
   "other": "Marcando {{n}} fotos como {{state}}"
  },
  "steps.showingPhotos": {
   "v": "n",
   "one": "Mostrando {{n}} foto",
   "other": "Mostrando {{n}} fotos"
  },
  "steps.viewingImages": {
   "v": "n",
   "one": "Mirando {{n}} foto",
   "other": "Mirando {{n}} fotos"
  },
  "servers.roles.roleRow": {
   "text": "{{a}} · {{b}}",
   "parts": {
    "a": {
     "v": "perms",
     "one": "{{perms}} permiso",
     "other": "{{perms}} permisos"
    },
    "b": {
     "v": "n",
     "one": "{{n}} miembro",
     "other": "{{n}} miembros"
    }
   }
  },
  "history.merge.done": {
   "v": "n",
   "one": "Fusionado: {{n}} archivo cambiado en el proyecto en vivo.",
   "other": "Fusionado: {{n}} archivos cambiados en el proyecto en vivo."
  },
  "history.restore.done": {
   "v": "n",
   "one": "Recuperado: {{n}} archivo cambiado.",
   "other": "Recuperado: {{n}} archivos cambiados."
  },
  "history.branch.body": {
   "v": "n",
   "one": "Cambia aparte del proyecto en vivo: {{n}} cambio desde que empezó. La app publicada sigue igual hasta que se fusione la rama.",
   "other": "Cambia aparte del proyecto en vivo: {{n}} cambios desde que empezó. La app publicada sigue igual hasta que se fusione la rama."
  },
  "history.row.steps": {
   "v": "n",
   "one": "{{n}} paso",
   "other": "{{n}} pasos"
  },
  "history.row.branches": {
   "v": "n",
   "one": "{{n}} rama",
   "other": "{{n}} ramas"
  },
  "history.undo.done": {
   "v": "n",
   "one": "Retirado: {{n}} archivo cambiado.",
   "other": "Retirado: {{n}} archivos cambiados."
  }
 },
 "fr": {
  "devices.linkedToHosts": {
   "v": "n",
   "one": "Associé à {{n}} hôte",
   "other": "Associé à {{n}} hôtes"
  },
  "info.k.accessOnly": {
   "v": "n",
   "one": "{{n}} assistant choisi",
   "other": "{{n}} assistants choisis"
  },
  "info.k.dataKeys": {
   "v": "n",
   "one": "{{n}} clé enregistrée · partagées avec les assistants : {{s}}",
   "other": "{{n}} clés enregistrées · partagées avec les assistants : {{s}}"
  },
  "info.k.drawn": {
   "v": "n",
   "one": "{{n}} trait{{m}}",
   "other": "{{n}} traits{{m}}"
  },
  "info.k.files": {
   "v": "n",
   "one": "{{n}} fichier · {{size}}",
   "other": "{{n}} fichiers · {{size}}"
  },
  "info.k.generatedFrom": {
   "v": "n",
   "one": "Générée à partir de {{n}} photo de référence",
   "other": "Générée à partir de {{n}} photos de référence"
  },
  "info.k.links": {
   "v": "n",
   "one": "{{n}} lien",
   "other": "{{n}} liens"
  },
  "info.k.model3dAnimations": {
   "v": "n",
   "one": "{{n}} animation",
   "other": "{{n}} animations"
  },
  "info.k.model3dMaterials": {
   "v": "n",
   "one": "{{n}} matériau",
   "other": "{{n}} matériaux"
  },
  "info.k.model3dScene": {
   "v": "n",
   "one": "Construit à partir de {{n}} forme{{script}}",
   "other": "Construit à partir de {{n}} formes{{script}}"
  },
  "info.k.model3dTextures": {
   "v": "n",
   "one": "{{n}} texture",
   "other": "{{n}} textures"
  },
  "info.k.sections": {
   "v": "n",
   "one": "{{n}} section",
   "other": "{{n}} sections"
  },
  "info.k.steps": {
   "v": "n",
   "one": "{{n}} étape",
   "other": "{{n}} étapes"
  },
  "info.referencesFromChat": {
   "v": "n",
   "one": "{{n}} photo de la conversation",
   "other": "{{n}} photos de la conversation"
  },
  "info.sync.files": {
   "v": "n",
   "one": "{{n}} fichier de projet",
   "other": "{{n}} fichiers de projet"
  },
  "notebook.actions.photosToChat": {
   "v": "n",
   "one": "Envoyer {{n}} photo dans une conversation…",
   "other": "Envoyer {{n}} photos dans une conversation…"
  },
  "notebook.actions.photosToProject": {
   "v": "n",
   "one": "Copier {{n}} photo dans un projet…",
   "other": "Copier {{n}} photos dans un projet…"
  },
  "notebook.actions.photosZip": {
   "v": "n",
   "one": "Exporter {{n}} photo en ZIP (avec légendes)…",
   "other": "Exporter {{n}} photos en ZIP (avec légendes)…"
  },
  "notebook.actions.savePhotos": {
   "v": "n",
   "one": "Enregistrer {{n}} photo dans la galerie",
   "other": "Enregistrer {{n}} photos dans la galerie"
  },
  "notebook.photos.copied": {
   "v": "n",
   "one": "{{n}} photo copiée dans {{p}} / images",
   "other": "{{n}} photos copiées dans {{p}} / images"
  },
  "notebook.toServer.skipped": {
   "v": "n",
   "one": "{{n}} projet reste à vous — ses fichiers ne sont pas encore partagés",
   "other": "{{n}} projets restent à vous — leurs fichiers ne sont pas encore partagés"
  },
  "notebook.ui.jobsScreen.chunksPassageS": {
   "v": "chunks",
   "one": " — {{chunks}} passage",
   "other": " — {{chunks}} passages"
  },
  "notebook.ui.jobsScreen.pagesPageS": {
   "v": "pages",
   "one": " — {{pages}} page",
   "other": " — {{pages}} pages"
  },
  "notebook.ui.workflowPanels.filesChanged": {
   "v": "n",
   "one": "{{n}} fichier modifié",
   "other": "{{n}} fichiers modifiés"
  },
  "notify.imported": {
   "v": "n",
   "one": "Import de {{n}} élément",
   "other": "Import de {{n}} éléments"
  },
  "notify.importedFiles": {
   "v": "n",
   "one": "{{n}} fichier",
   "other": "{{n}} fichiers"
  },
  "notify.importedWorkflows": {
   "v": "n",
   "one": "{{n}} workflow",
   "other": "{{n}} workflows"
  },
  "notify.importedWorkspaces": {
   "v": "n",
   "one": "{{n}} espace de travail",
   "other": "{{n}} espaces de travail"
  },
  "people.mute.days": {
   "v": "n",
   "one": "{{n}} jour",
   "other": "{{n}} jours"
  },
  "people.mute.hours": {
   "v": "n",
   "one": "{{n}} heure",
   "other": "{{n}} heures"
  },
  "people.mute.weeks": {
   "v": "n",
   "one": "{{n}} semaine",
   "other": "{{n}} semaines"
  },
  "plans.f.servers": {
   "v": "n",
   "one": "Posséder {{n}} serveur",
   "other": "Posséder {{n}} serveurs"
  },
  "profile.onHosts": {
   "v": "n",
   "one": "Synchronisé avec {{n}} hôte",
   "other": "Synchronisé avec {{n}} hôtes"
  },
  "profile.serversThere": {
   "v": "n",
   "one": "{{n}} serveur là-bas",
   "other": "{{n}} serveurs là-bas"
  },
  "projects.pasteSaved": {
   "v": "n",
   "one": "{{n}} variable enregistrée, scellée sur l’hôte — redéployez pour l’utiliser",
   "other": "{{n}} variables enregistrées, scellées sur l’hôte — redéployez pour les utiliser"
  },
  "room.actions.syncDone": {
   "v": "n",
   "one": "Synchronisé avec {{name}} — {{n}} message envoyé",
   "other": "Synchronisé avec {{name}} — {{n}} messages envoyés"
  },
  "room.attach.pages": {
   "v": "n",
   "one": "{{n}} page",
   "other": "{{n}} pages"
  },
  "room.hostStep.delegate": {
   "v": "n",
   "one": "A sollicité {{n}} aide",
   "other": "A sollicité {{n}} aides"
  },
  "room.info.messagesN": {
   "v": "n",
   "one": "{{n}} message",
   "other": "{{n}} messages"
  },
  "room.posts.entries": {
   "v": "n",
   "one": "{{n}} pièce jointe",
   "other": "{{n}} pièces jointes"
  },
  "room.trace.lookup": {
   "v": "hits",
   "one": "A consulté des sources · {{hits}} passage",
   "other": "A consulté des sources · {{hits}} passages"
  },
  "room.trace.vision": {
   "v": "v0",
   "one": "A regardé {{v0}} photo",
   "other": "A regardé {{v0}} photos"
  },
  "server.account.ownsServers": {
   "v": "n",
   "one": "Vous possédez {{n}} serveur : supprimez-le ou cédez-le d’abord à quelqu’un.",
   "other": "Vous possédez {{n}} serveurs : supprimez-les ou cédez-les d’abord à quelqu’un."
  },
  "server.billing.serverLimit": {
   "v": "n",
   "one": "Votre offre vous permet de posséder {{n}} serveur ici. Passez à une offre supérieure pour en créer plus, ou supprimez-en un.",
   "other": "Votre offre vous permet de posséder {{n}} serveurs ici. Passez à une offre supérieure pour en créer plus, ou supprimez-en un."
  },
  "servers.assistants.someFolders": {
   "v": "n",
   "one": "{{n}} dossier de la Bibliothèque",
   "other": "{{n}} dossiers de la Bibliothèque"
  },
  "servers.join.members": {
   "v": "n",
   "one": "{{n}} membre",
   "other": "{{n}} membres"
  },
  "servers.join.ready": {
   "v": "n",
   "one": "#{{handle}} · {{name}} — {{n}} membre. Rejoindre ?",
   "other": "#{{handle}} · {{name}} — {{n}} membres. Rejoindre ?"
  },
  "servers.notebookOn": {
   "v": "n",
   "one": "Synchronisation de la Bibliothèque — {{n}} élément envoyé",
   "other": "Synchronisation de la Bibliothèque — {{n}} éléments envoyés"
  },
  "servers.people.count": {
   "v": "n",
   "one": "{{n}} membre",
   "other": "{{n}} membres"
  },
  "servers.roles.permCount": {
   "v": "n",
   "one": "{{n}} autorisation",
   "other": "{{n}} autorisations"
  },
  "servers.spaceSheet.rooms": {
   "v": "n",
   "one": "{{n}} salon",
   "other": "{{n}} salons"
  },
  "servers.sync.someFolders": {
   "v": "n",
   "one": "{{n}} dossier",
   "other": "{{n}} dossiers"
  },
  "settings.embed.done": {
   "v": "n",
   "one": "{{n}} document vectorisé.",
   "other": "{{n}} documents vectorisés."
  },
  "settings.nav.hostsCount": {
   "v": "n",
   "one": "{{n}} hôte associé · synchronisation et serveurs",
   "other": "{{n}} hôtes associés · synchronisation et serveurs"
  },
  "settings.nav.mcpCount": {
   "v": "n",
   "one": "{{n}} serveur · outils pour les assistants",
   "other": "{{n}} serveurs · outils pour les assistants"
  },
  "steps.copyImagesToProject": {
   "v": "n",
   "one": "Copie de {{n}} image dans un projet",
   "other": "Copie de {{n}} images dans un projet"
  },
  "steps.editingADocumentChangeS": {
   "v": "p1",
   "one": "Modification d’un document ({{p1}} changement)",
   "other": "Modification d’un document ({{p1}} changements)"
  },
  "steps.generatingImageFrom": {
   "v": "n",
   "one": "Création d’une image à partir de {{n}} référence",
   "other": "Création d’une image à partir de {{n}} références"
  },
  "steps.lookingAtPhotos": {
   "v": "n",
   "one": "Examen de {{n}} photo",
   "other": "Examen de {{n}} photos"
  },
  "steps.savingWebImages": {
   "v": "n",
   "one": "Récupération de {{n}} image du web",
   "other": "Récupération de {{n}} images du web"
  },
  "steps.sendingFiles": {
   "v": "n",
   "one": "Ajout de {{n}} fichier à la discussion",
   "other": "Ajout de {{n}} fichiers à la discussion"
  },
  "steps.sendingToMachine": {
   "v": "n",
   "one": "Copie de {{n}} image sur la machine",
   "other": "Copie de {{n}} images sur la machine"
  },
  "steps.settingReview": {
   "v": "n",
   "one": "{{n}} photo marquée comme {{state}}",
   "other": "{{n}} photos marquées comme {{state}}"
  },
  "steps.showingPhotos": {
   "v": "n",
   "one": "Affichage de {{n}} photo",
   "other": "Affichage de {{n}} photos"
  },
  "steps.viewingImages": {
   "v": "n",
   "one": "Examen de {{n}} photo",
   "other": "Examen de {{n}} photos"
  },
  "servers.roles.roleRow": {
   "text": "{{a}} · {{b}}",
   "parts": {
    "a": {
     "v": "perms",
     "one": "{{perms}} autorisation",
     "other": "{{perms}} autorisations"
    },
    "b": {
     "v": "n",
     "one": "{{n}} membre",
     "other": "{{n}} membres"
    }
   }
  },
  "history.merge.done": {
   "v": "n",
   "one": "Fusionné — {{n}} fichier modifié dans le projet en ligne.",
   "other": "Fusionné — {{n}} fichiers modifiés dans le projet en ligne."
  },
  "history.restore.done": {
   "v": "n",
   "one": "Récupéré — {{n}} fichier modifié.",
   "other": "Récupéré — {{n}} fichiers modifiés."
  },
  "history.branch.body": {
   "v": "n",
   "one": "Modifiée à part du projet en ligne — {{n}} changement depuis sa création. L’app publiée reste telle quelle jusqu’à la fusion de la branche.",
   "other": "Modifiée à part du projet en ligne — {{n}} changements depuis sa création. L’app publiée reste telle quelle jusqu’à la fusion de la branche."
  },
  "history.row.steps": {
   "v": "n",
   "one": "{{n}} étape",
   "other": "{{n}} étapes"
  },
  "history.row.branches": {
   "v": "n",
   "one": "{{n}} branche",
   "other": "{{n}} branches"
  },
  "history.undo.done": {
   "v": "n",
   "one": "Retiré — {{n}} fichier modifié.",
   "other": "Retiré — {{n}} fichiers modifiés."
  }
 },
 "de": {
  "devices.linkedToHosts": {
   "v": "n",
   "one": "Mit {{n}} Host verknüpft",
   "other": "Mit {{n}} Hosts verknüpft"
  },
  "info.k.accessOnly": {
   "v": "n",
   "one": "{{n}} ausgewählter Assistent",
   "other": "{{n}} ausgewählte Assistenten"
  },
  "info.k.dataKeys": {
   "v": "n",
   "one": "{{n}} gespeicherter Schlüssel, {{s}} mit Assistenten geteilt",
   "other": "{{n}} gespeicherte Schlüssel, {{s}} mit Assistenten geteilt"
  },
  "info.k.drawn": {
   "v": "n",
   "one": "{{n}} Strich{{m}}",
   "other": "{{n}} Striche{{m}}"
  },
  "info.k.files": {
   "v": "n",
   "one": "{{n}} Datei · {{size}}",
   "other": "{{n}} Dateien · {{size}}"
  },
  "info.k.generatedFrom": {
   "v": "n",
   "one": "Aus {{n}} Referenzfoto erzeugt",
   "other": "Aus {{n}} Referenzfotos erzeugt"
  },
  "info.k.links": {
   "v": "n",
   "one": "{{n}} Link",
   "other": "{{n}} Links"
  },
  "info.k.model3dAnimations": {
   "v": "n",
   "one": "{{n}} Animation",
   "other": "{{n}} Animationen"
  },
  "info.k.model3dMaterials": {
   "v": "n",
   "one": "{{n}} Material",
   "other": "{{n}} Materialien"
  },
  "info.k.model3dScene": {
   "v": "n",
   "one": "Aus {{n}} Form gebaut{{script}}",
   "other": "Aus {{n}} Formen gebaut{{script}}"
  },
  "info.k.model3dTextures": {
   "v": "n",
   "one": "{{n}} Textur",
   "other": "{{n}} Texturen"
  },
  "info.k.sections": {
   "v": "n",
   "one": "{{n}} Abschnitt",
   "other": "{{n}} Abschnitte"
  },
  "info.k.steps": {
   "v": "n",
   "one": "{{n}} Schritt",
   "other": "{{n}} Schritte"
  },
  "info.referencesFromChat": {
   "v": "n",
   "one": "{{n}} Foto aus dem Gespräch",
   "other": "{{n}} Fotos aus dem Gespräch"
  },
  "info.sync.files": {
   "v": "n",
   "one": "{{n}} Projektdatei",
   "other": "{{n}} Projektdateien"
  },
  "notebook.actions.photosToChat": {
   "v": "n",
   "one": "{{n}} Foto an ein Gespräch senden…",
   "other": "{{n}} Fotos an ein Gespräch senden…"
  },
  "notebook.actions.photosToProject": {
   "v": "n",
   "one": "{{n}} Foto in ein Projekt kopieren…",
   "other": "{{n}} Fotos in ein Projekt kopieren…"
  },
  "notebook.actions.photosZip": {
   "v": "n",
   "one": "{{n}} Foto als ZIP exportieren (mit Bildunterschriften)…",
   "other": "{{n}} Fotos als ZIP exportieren (mit Bildunterschriften)…"
  },
  "notebook.actions.savePhotos": {
   "v": "n",
   "one": "{{n}} Foto in der Galerie speichern",
   "other": "{{n}} Fotos in der Galerie speichern"
  },
  "notebook.photos.copied": {
   "v": "n",
   "one": "{{n}} Foto nach {{p}} / images kopiert",
   "other": "{{n}} Fotos nach {{p}} / images kopiert"
  },
  "notebook.toServer.skipped": {
   "v": "n",
   "one": "{{n}} Projekt bleibt deins — seine Dateien werden noch nicht geteilt",
   "other": "{{n}} Projekte bleiben deine — ihre Dateien werden noch nicht geteilt"
  },
  "notebook.ui.jobsScreen.chunksPassageS": {
   "v": "chunks",
   "one": " — {{chunks}} Passage",
   "other": " — {{chunks}} Passagen"
  },
  "notebook.ui.jobsScreen.pagesPageS": {
   "v": "pages",
   "one": " — {{pages}} Seite",
   "other": " — {{pages}} Seiten"
  },
  "notebook.ui.workflowPanels.filesChanged": {
   "v": "n",
   "one": "{{n}} Datei geändert",
   "other": "{{n}} Dateien geändert"
  },
  "notify.imported": {
   "v": "n",
   "one": "{{n}} Element wird importiert",
   "other": "{{n}} Elemente werden importiert"
  },
  "notify.importedFiles": {
   "v": "n",
   "one": "{{n}} Datei",
   "other": "{{n}} Dateien"
  },
  "notify.importedWorkflows": {
   "v": "n",
   "one": "{{n}} Workflow",
   "other": "{{n}} Workflows"
  },
  "notify.importedWorkspaces": {
   "v": "n",
   "one": "{{n}} Arbeitsbereich",
   "other": "{{n}} Arbeitsbereiche"
  },
  "people.mute.days": {
   "v": "n",
   "one": "{{n}} Tag",
   "other": "{{n}} Tage"
  },
  "people.mute.hours": {
   "v": "n",
   "one": "{{n}} Stunde",
   "other": "{{n}} Stunden"
  },
  "people.mute.months": {
   "v": "n",
   "one": "{{n}} Monat",
   "other": "{{n}} Monate"
  },
  "people.mute.weeks": {
   "v": "n",
   "one": "{{n}} Woche",
   "other": "{{n}} Wochen"
  },
  "profile.onHosts": {
   "v": "n",
   "one": "Mit {{n}} Host synchronisiert",
   "other": "Mit {{n}} Hosts synchronisiert"
  },
  "projects.pasteSaved": {
   "v": "n",
   "one": "{{n}} Variable gespeichert, auf dem Host versiegelt — stelle erneut bereit, um sie zu nutzen",
   "other": "{{n}} Variablen gespeichert, auf dem Host versiegelt — stelle erneut bereit, um sie zu nutzen"
  },
  "room.actions.syncDone": {
   "v": "n",
   "one": "Synchron mit {{name}} — {{n}} Nachricht gesendet",
   "other": "Synchron mit {{name}} — {{n}} Nachrichten gesendet"
  },
  "room.attach.pages": {
   "v": "n",
   "one": "{{n}} Seite",
   "other": "{{n}} Seiten"
  },
  "room.info.messagesN": {
   "v": "n",
   "one": "{{n}} Nachricht",
   "other": "{{n}} Nachrichten"
  },
  "room.message.deleteFiles": {
   "v": "n",
   "one": "Auch ihre Datei aus der Bibliothek löschen ({{n}})",
   "other": "Auch ihre Dateien aus der Bibliothek löschen ({{n}})"
  },
  "room.trace.lookup": {
   "v": "hits",
   "one": "Hat nachgeschlagen · {{hits}} Passage",
   "other": "Hat nachgeschlagen · {{hits}} Passagen"
  },
  "room.trace.vision": {
   "v": "v0",
   "one": "Hat {{v0}} Foto angesehen",
   "other": "Hat {{v0}} Fotos angesehen"
  },
  "servers.join.members": {
   "v": "n",
   "one": "{{n}} Mitglied",
   "other": "{{n}} Mitglieder"
  },
  "servers.join.ready": {
   "v": "n",
   "one": "#{{handle}} · {{name}} — {{n}} Mitglied. Beitreten?",
   "other": "#{{handle}} · {{name}} — {{n}} Mitglieder. Beitreten?"
  },
  "servers.notebookOn": {
   "v": "n",
   "one": "Bibliothek wird synchronisiert — {{n}} Element gesendet",
   "other": "Bibliothek wird synchronisiert — {{n}} Elemente gesendet"
  },
  "servers.people.count": {
   "v": "n",
   "one": "{{n}} Mitglied",
   "other": "{{n}} Mitglieder"
  },
  "servers.roles.permCount": {
   "v": "n",
   "one": "{{n}} Berechtigung",
   "other": "{{n}} Berechtigungen"
  },
  "settings.embed.done": {
   "v": "n",
   "one": "{{n}} Dokument eingebettet.",
   "other": "{{n}} Dokumente eingebettet."
  },
  "settings.nav.hostsCount": {
   "v": "n",
   "one": "{{n}} Host verknüpft · Synchronisation und Server",
   "other": "{{n}} Hosts verknüpft · Synchronisation und Server"
  },
  "steps.copyImagesToProject": {
   "v": "n",
   "one": "{{n}} Bild wird in ein Projekt kopiert",
   "other": "{{n}} Bilder werden in ein Projekt kopiert"
  },
  "steps.editingADocumentChangeS": {
   "v": "p1",
   "one": "Dokument wird bearbeitet ({{p1}} Änderung)",
   "other": "Dokument wird bearbeitet ({{p1}} Änderungen)"
  },
  "steps.generatingImageFrom": {
   "v": "n",
   "one": "Bild wird aus {{n}} Referenz erstellt",
   "other": "Bild wird aus {{n}} Referenzen erstellt"
  },
  "steps.lookingAtPhotos": {
   "v": "n",
   "one": "{{n}} Foto wird angesehen",
   "other": "{{n}} Fotos werden angesehen"
  },
  "steps.savingWebImages": {
   "v": "n",
   "one": "{{n}} Bild wird aus dem Web geholt",
   "other": "{{n}} Bilder werden aus dem Web geholt"
  },
  "steps.sendingFiles": {
   "v": "n",
   "one": "{{n}} Datei wird in den Chat geholt",
   "other": "{{n}} Dateien werden in den Chat geholt"
  },
  "steps.sendingToMachine": {
   "v": "n",
   "one": "{{n}} Bild wird auf die Maschine kopiert",
   "other": "{{n}} Bilder werden auf die Maschine kopiert"
  },
  "steps.settingReview": {
   "v": "n",
   "one": "{{n}} Foto wird als {{state}} markiert",
   "other": "{{n}} Fotos werden als {{state}} markiert"
  },
  "steps.showingPhotos": {
   "v": "n",
   "one": "{{n}} Foto wird gezeigt",
   "other": "{{n}} Fotos werden gezeigt"
  },
  "steps.viewingImages": {
   "v": "n",
   "one": "{{n}} Foto wird angesehen",
   "other": "{{n}} Fotos werden angesehen"
  },
  "servers.roles.roleRow": {
   "text": "{{a}} · {{b}}",
   "parts": {
    "a": {
     "v": "perms",
     "one": "{{perms}} Berechtigung",
     "other": "{{perms}} Berechtigungen"
    },
    "b": {
     "v": "n",
     "one": "{{n}} Mitglied",
     "other": "{{n}} Mitglieder"
    }
   }
  },
  "history.merge.done": {
   "v": "n",
   "one": "Zusammengeführt – {{n}} Datei im Live-Projekt geändert.",
   "other": "Zusammengeführt – {{n}} Dateien im Live-Projekt geändert."
  },
  "history.restore.done": {
   "v": "n",
   "one": "Zurückgeholt – {{n}} Datei geändert.",
   "other": "Zurückgeholt – {{n}} Dateien geändert."
  },
  "history.branch.body": {
   "v": "n",
   "one": "Getrennt vom Live-Projekt geändert – {{n}} Änderung seit dem Start. Die veröffentlichte App bleibt, wie sie ist, bis der Branch zusammengeführt wird.",
   "other": "Getrennt vom Live-Projekt geändert – {{n}} Änderungen seit dem Start. Die veröffentlichte App bleibt, wie sie ist, bis der Branch zusammengeführt wird."
  },
  "history.row.steps": {
   "v": "n",
   "one": "{{n}} Schritt",
   "other": "{{n}} Schritte"
  },
  "history.row.branches": {
   "v": "n",
   "one": "{{n}} Branch",
   "other": "{{n}} Branches"
  },
  "history.undo.done": {
   "v": "n",
   "one": "Zurückgenommen – {{n}} Datei geändert.",
   "other": "Zurückgenommen – {{n}} Dateien geändert."
  }
 }
};
