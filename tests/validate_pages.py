import json
import os
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


PUBLISHED_PAGES = (
    "index.html",
    "cruce-datos.html",
    "cotizador.html",
    "cotizador-productos-cerrados.html",
    "macro-pesados.html",
    "usuarios.html",
)
MODULE_PERMISSIONS = {
    "index.html": "justificador",
    "cruce-datos.html": "cruce_datos",
    "cotizador.html": "cotizador_rc",
    "cotizador-productos-cerrados.html": "productos_cerrados",
    "macro-pesados.html": "macro_pesados",
    "usuarios.html": "usuarios",
}
CRUCE_STYLES = (
    "public/estilo/components/auth.css",
    "public/estilo/modules/cruce-datos/base.css",
    "public/estilo/modules/cruce-datos/theme.css",
    "public/estilo/modules/cruce-datos/data-input.css",
    "public/estilo/modules/cruce-datos/policies.css",
    "public/estilo/modules/cruce-datos/documents.css",
)
CRUCE_SCRIPTS = (
    "public/js/domain/reconciliation.js",
    "public/js/modules/cruce-datos/core.js",
    "public/js/modules/cruce-datos/policies.js",
    "public/js/modules/cruce-datos/parameters.js",
    "public/js/modules/cruce-datos/data-input.js",
    "public/js/modules/cruce-datos/reconciliation.js",
    "public/js/modules/cruce-datos/exports-workspace.js",
    "public/js/modules/cruce-datos/documents.js",
)
CRUCE_AUTH_SCRIPTS = (
    "public/js/config/supabase.js",
    "public/js/services/auth.js",
)
REQUIRED_ASSETS = (
    "public/js/domain/productos-cerrados.js",
    "public/js/services/product-parameters-repository.js",
    "public/estilo/modules/productos-cerrados-parameters.css",
    "public/js/config/modules.js",
    "public/js/services/users-repository.js",
    "public/js/core/policy-validation.js",
    "public/js/services/private-storage.js",
    "public/js/services/admin-mfa.js",
    "public/js/services/catalog-repository.js",
    "public/estilo/design-system.css",
    "public/estilo/modules/usuarios.css",
    *CRUCE_STYLES,
    "public/js/pages/navigation.js",
    "public/js/modules/usuarios.js",
    *CRUCE_AUTH_SCRIPTS,
    "public/js/vendor/jszip-3.10.1.min.js",
    *CRUCE_SCRIPTS,
    "public/js/data/macro_pesados_catalog.js",
    "public/js/modules/macro_pesados.js",
    "public/js/data/productos_cerrados_catalog.js",
    "public/js/modules/cotizador_productos_cerrados.js",
    # La hoja se carga dentro del documento de impresión generado por Macro Pesados.
    "public/estilo/modules/macro-pesados-export.css",
    "public/templates/Plantilla_ACTUAL.xlsx",
    "public/templates/Plantilla_MES_ANTERIOR.xlsx",
)
REQUIRED_SCRIPT_SEQUENCES = {
    "cruce-datos.html": (
        *CRUCE_AUTH_SCRIPTS,
        "public/js/vendor/jszip-3.10.1.min.js",
        *CRUCE_SCRIPTS,
    ),
    "usuarios.html": (
        *CRUCE_AUTH_SCRIPTS,
        "public/js/services/users-repository.js",
        "public/js/modules/usuarios.js",
    ),
    "macro-pesados.html": (
        "public/js/data/macro_pesados_catalog.js",
        "public/js/modules/macro_pesados.js",
    ),
    "cotizador-productos-cerrados.html": (
        "public/js/domain/productos-cerrados.js",
        "public/js/services/product-parameters-repository.js",
        "public/js/data/productos_cerrados_catalog.js",
        "public/js/services/catalog-repository.js",
        "public/js/modules/cotizador_productos_cerrados.js",
    ),
}
REQUIRED_ELEMENT_IDS = {
    "cotizador-productos-cerrados.html": (
        "tabCotizador", "tabParametros", "quoteTab", "settingsTab",
        "paramsConnectionStatus", "parametersQuoteNotice", "configCoverageRows",
        "configDeductibleRows", "saveParams", "reloadParams",
    ),
    "cruce-datos.html": (
        "authGate",
        "authLoginForm",
        "actualPaste",
        "anteriorPaste",
        "policySearchInput",
        "fichaPdfUpload",
    ),
    "usuarios.html": (
        "authGate",
        "authLoginForm",
        "userForm",
        "usersTableBody",
    ),
}


class LocalReferences(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []
        self.scripts = []
        self.ids = set()
        self.inline_script = False
        self.inline_style = False
        self._inside_inline_script = False

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if attributes.get("id"):
            self.ids.add(attributes["id"])
        if tag == "style" or "style" in attributes:
            self.inline_style = True
        if tag == "script":
            source = attributes.get("src")
            if source:
                self.scripts.append(source)
            else:
                self._inside_inline_script = True
        for name in ("href", "src"):
            value = attributes.get(name)
            if value:
                self.urls.append(value)

    def handle_data(self, data):
        if self._inside_inline_script and data.strip():
            self.inline_script = True

    def handle_endtag(self, tag):
        if tag == "script":
            self._inside_inline_script = False

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)


def main():
    if len(sys.argv) != 2:
        raise SystemExit("Uso: python tests/validate_pages.py <directorio-publicado>")

    root = Path(sys.argv[1]).resolve()
    errors = []

    version_path = root / "version.json"
    if not version_path.is_file():
        errors.append("Falta version.json")
    else:
        try:
            release = json.loads(version_path.read_text(encoding="utf-8"))
            version = release.get("version", "")
            date = release.get("date", "")
            commit = release.get("commit", "")
            run_number = release.get("run_number")
            if not re.fullmatch(r"\d{4}\.\d{2}\.\d{2}\.\d+", version):
                errors.append(f"Version invalida en version.json: {version}")
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
                errors.append(f"Fecha invalida en version.json: {date}")
            if not re.fullmatch(r"[0-9a-f]{40}", commit):
                errors.append(f"Commit invalido en version.json: {commit}")
            if not isinstance(run_number, int) or run_number < 1:
                errors.append(f"run_number invalido en version.json: {run_number}")
        except (OSError, json.JSONDecodeError) as error:
            errors.append(f"No se pudo leer version.json: {error}")

    navigation_source = root / "public/js/pages/navigation.js"
    if navigation_source.is_file():
        navigation_text = navigation_source.read_text(encoding="utf-8")
        if "fetch('version.json', { cache: 'no-store' })" not in navigation_text:
            errors.append("La navegacion no consulta version.json sin cache")
        if "window.ERPModules" not in navigation_text:
            errors.append("La navegacion no utiliza el registro compartido de modulos")

    registry_path = root / "public/js/config/modules.js"
    if registry_path.is_file():
        match = re.search(r"const definitions = (\[[\s\S]*?\n  \]);", registry_path.read_text(encoding="utf-8"))
        try:
            definitions = json.loads(match.group(1)) if match else []
            actual_permissions = {entry["route"]: entry["id"] for entry in definitions}
            if actual_permissions != MODULE_PERMISSIONS:
                errors.append("El registro compartido no contiene todos los permisos y rutas requeridos")
        except (ValueError, KeyError, TypeError):
            errors.append("El registro compartido de modulos no es valido")

    cruce_text = "".join(
        (root / asset).read_text(encoding="utf-8")
        for asset in CRUCE_SCRIPTS
        if (root / asset).is_file()
    )
    if "PDF_REFERENCE_2752" in cruce_text or "JVBERi0" in cruce_text:
        errors.append("El Conciliador incluye un PDF contractual precargado")

    expected_sha = os.environ.get("GITHUB_SHA", "")
    expected_nav_version = expected_sha[:12] if re.fullmatch(r"[0-9a-f]{40}", expected_sha) else ""

    for page in PUBLISHED_PAGES:
        if not (root / page).is_file():
            errors.append(f"Falta la pagina publicada: {page}")

    for asset in REQUIRED_ASSETS:
        if not (root / asset).is_file():
            errors.append(f"Falta un recurso requerido: {asset}")

    for private_path in ("erp", "tests", "views", "public/css", "capturacion_facturacion.html"):
        if (root / private_path).exists():
            errors.append(f"El artefacto incluye contenido no publicable: {private_path}")

    for html_path in root.rglob("*.html"):
        parser = LocalReferences()
        parser.feed(html_path.read_text(encoding="utf-8"))
        if html_path.parent == root and html_path.name in PUBLISHED_PAGES:
            scripts = [urlsplit(value).path for value in parser.scripts]
            try:
                registry_index = scripts.index("public/js/config/modules.js")
                navigation_index = scripts.index("public/js/pages/navigation.js")
                if registry_index >= navigation_index:
                    errors.append(f"{html_path.name} carga el registro despues de la navegacion")
            except ValueError:
                errors.append(f"{html_path.name} no carga registro y navegacion compartidos")
        if html_path.parent == root and html_path.name in PUBLISHED_PAGES and expected_nav_version:
            expected_navigation = f"public/js/pages/navigation.js?v={expected_nav_version}"
            if expected_navigation not in parser.scripts:
                errors.append(f"{html_path.name} no usa la version de navegacion esperada")
        if html_path.parent == root and html_path.name in REQUIRED_SCRIPT_SEQUENCES:
            if parser.inline_script:
                errors.append(f"{html_path.name} todavía contiene JavaScript incrustado")
            if html_path.name == "cruce-datos.html" and parser.inline_style:
                errors.append("cruce-datos.html todavía contiene estilos incrustados")

            actual_scripts = [urlsplit(value).path for value in parser.scripts]
            position = 0
            for asset in REQUIRED_SCRIPT_SEQUENCES[html_path.name]:
                try:
                    position = actual_scripts.index(asset, position) + 1
                except ValueError:
                    errors.append(
                        f"{html_path.name} debe cargar {asset} en el orden requerido"
                    )
                    break

        if html_path.parent == root and html_path.name in REQUIRED_ELEMENT_IDS:
            for element_id in REQUIRED_ELEMENT_IDS[html_path.name]:
                if element_id not in parser.ids:
                    errors.append(f"{html_path.name} no contiene el control #{element_id}")

        for value in parser.urls:
            url = urlsplit(value)
            if url.scheme or url.netloc or not url.path:
                continue

            target = (html_path.parent / unquote(url.path)).resolve()
            try:
                target.relative_to(root)
            except ValueError:
                errors.append(f"{html_path.relative_to(root)} apunta fuera del sitio: {value}")
                continue

            if target.is_dir():
                target = target / "index.html"
            if not target.is_file():
                errors.append(f"{html_path.relative_to(root)} referencia un archivo inexistente: {value}")

    if errors:
        raise SystemExit("\n".join(errors))

    print("PASS: paginas publicadas y rutas internas verificadas")


if __name__ == "__main__":
    main()
