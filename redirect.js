window.msalRedirectBridge.broadcastResponseToMainFrame().catch(function (err) {
  console.error(err);
  document.body.textContent = "Anmeldung konnte nicht abgeschlossen werden. ";
  var a = document.createElement("a");
  a.href = "./";
  a.textContent = "Zurück zur App";
  document.body.appendChild(a);
});
