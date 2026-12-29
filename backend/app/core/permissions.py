"""
Role-Based Access Control (RBAC) permission definitions and role presets.
"""
from typing import Dict, Any, List


class AppPermission:
    DASHBOARD_VIEW = "dashboard:view"
    QUOTATIONS_SEARCH = "quotations:search"
    QUOTATIONS_VIEW_COMMERCIAL = "quotations:view_commercial"
    QUOTATIONS_EDIT = "quotations:edit"
    QUOTATIONS_ARCHIVE = "quotations:archive"

    DOCS_UPLOAD = "documents:upload"
    DOCS_REVIEW = "documents:review"
    DOCS_APPROVE = "documents:approve"

    PRICING_VIEW = "pricing:view"
    PRICING_COMPARE = "pricing:compare"

    SPECS_VIEW = "specifications:view"
    SPECS_EDIT = "specifications:edit"

    REPORTS_EXPORT = "reports:export"
    CUSTOM_FIELDS_MANAGE = "custom_fields:manage"
    SEARCH_CONFIG_MANAGE = "search_config:manage"

    USERS_VIEW = "users:view"
    USERS_MANAGE = "users:manage"

    BRANDING_MANAGE = "branding:manage"
    SYSTEM_SETTINGS_MANAGE = "system_settings:manage"
    SETTINGS_MANAGE = "system_settings:manage"
    AUDIT_VIEW = "audit:view"
    BACKUPS_MANAGE = "backups:manage"

    @classmethod
    def all_permissions(cls) -> List[str]:
        return [
            v for k, v in cls.__dict__.items()
            if not k.startswith("__") and isinstance(v, str)
        ]


def get_default_permissions_for_role(role_name: str) -> List[str]:
    """Return explicit list of permissions based on assigned role."""
    r = role_name.lower()
    if r in ("admin", "administrator"):
        return AppPermission.all_permissions()

    if r in ("purchase", "procurement", "manager"):
        return [
            AppPermission.QUOTATIONS_SEARCH,
            AppPermission.QUOTATIONS_VIEW_COMMERCIAL,
            AppPermission.QUOTATIONS_EDIT,
            AppPermission.QUOTATIONS_ARCHIVE,
            AppPermission.DOCS_UPLOAD,
            AppPermission.DOCS_REVIEW,
            AppPermission.DOCS_APPROVE,
            AppPermission.PRICING_VIEW,
            AppPermission.PRICING_COMPARE,
            AppPermission.SPECS_VIEW,
            AppPermission.SPECS_EDIT,
            AppPermission.REPORTS_EXPORT,
            AppPermission.USERS_VIEW,
            AppPermission.AUDIT_VIEW,
        ]

    if r in ("sales", "estimator"):
        return [
            AppPermission.QUOTATIONS_SEARCH,
            AppPermission.QUOTATIONS_VIEW_COMMERCIAL,
            AppPermission.QUOTATIONS_EDIT,
            AppPermission.PRICING_VIEW,
            AppPermission.PRICING_COMPARE,
            AppPermission.SPECS_VIEW,
            AppPermission.REPORTS_EXPORT,
        ]

    if r in ("technical", "engineering"):
        return [
            AppPermission.QUOTATIONS_SEARCH,
            AppPermission.SPECS_VIEW,
            AppPermission.SPECS_EDIT,
            AppPermission.REPORTS_EXPORT,
        ]

    # Standard user / viewer / default
    return [
        AppPermission.QUOTATIONS_SEARCH,
        AppPermission.QUOTATIONS_VIEW_COMMERCIAL,
        AppPermission.PRICING_VIEW,
        AppPermission.SPECS_VIEW,
        AppPermission.REPORTS_EXPORT,
    ]


def get_default_permissions(role: str = "user") -> Dict[str, Any]:
    """Legacy dictionary format matching the existing frontend state structure."""
    is_admin = role.lower() in ("admin", "administrator")
    return {
        "canView": True,
        "canCreate": is_admin or True,
        "canEdit": is_admin or True,
        "canDelete": is_admin,
        "canExport": True,
        "canImport": is_admin,
        "modules": {
            "search": True,
            "pricing": True,
            "analysis": True,
            "import": is_admin,
            "reports": True,
            "savedSearches": True,
            "audit": is_admin,
            "admin": is_admin,
        },
    }


def normalize_permissions(raw_perms: Any, role: str = "user") -> Dict[str, Any]:
    """
    Normalize permissions (whether list of AppPermission strings, partial/legacy dict, or None)
    into the canonical frontend & backend UserPermissions dictionary.
    """
    defaults = get_default_permissions(role)
    is_admin = str(role or "").strip().lower() in ("admin", "administrator")

    if isinstance(raw_perms, list):
        perm_set = {str(p).strip() for p in raw_perms if p}
        return {
            "canView": bool(
                is_admin
                or "dashboard:view" in perm_set
                or "quotations:search" in perm_set
                or "quotations:view_commercial" in perm_set
                or "pricing:view" in perm_set
                or "specifications:view" in perm_set
            ),
            "canCreate": is_admin or ("quotations:edit" in perm_set),
            "canEdit": is_admin or ("quotations:edit" in perm_set) or ("specifications:edit" in perm_set),
            "canDelete": is_admin or ("quotations:archive" in perm_set),
            "canExport": is_admin or ("reports:export" in perm_set),
            "canImport": is_admin or ("documents:upload" in perm_set) or ("documents:approve" in perm_set),
            "modules": {
                "search": is_admin or ("quotations:search" in perm_set),
                "pricing": is_admin or ("pricing:view" in perm_set) or ("pricing:compare" in perm_set),
                "analysis": is_admin or ("specifications:view" in perm_set) or ("specifications:edit" in perm_set),
                "import": is_admin or ("documents:upload" in perm_set) or ("documents:review" in perm_set) or ("documents:approve" in perm_set),
                "reports": is_admin or ("reports:export" in perm_set),
                "savedSearches": is_admin or ("quotations:search" in perm_set),
                "audit": is_admin or ("audit:view" in perm_set),
                "admin": is_admin or ("users:manage" in perm_set) or ("system_settings:manage" in perm_set),
            },
        }

    if isinstance(raw_perms, dict):
        # Handle corrupted dict where a list was merged under numeric keys ("0": "dashboard:view")
        if "modules" not in raw_perms:
            numeric_vals = [v for k, v in raw_perms.items() if str(k).isdigit() and isinstance(v, str)]
            inferred = normalize_permissions(numeric_vals, role) if numeric_vals else defaults
            return {
                "canView": bool(raw_perms.get("canView", inferred["canView"])),
                "canCreate": bool(raw_perms.get("canCreate", inferred["canCreate"])),
                "canEdit": bool(raw_perms.get("canEdit", inferred["canEdit"])),
                "canDelete": bool(raw_perms.get("canDelete", inferred["canDelete"])),
                "canExport": bool(raw_perms.get("canExport", inferred["canExport"])),
                "canImport": bool(raw_perms.get("canImport", inferred["canImport"])),
                "modules": inferred["modules"],
            }

        raw_modules = raw_perms.get("modules") if isinstance(raw_perms.get("modules"), dict) else {}
        return {
            "canView": bool(raw_perms.get("canView", defaults["canView"])),
            "canCreate": bool(raw_perms.get("canCreate", defaults["canCreate"])),
            "canEdit": bool(raw_perms.get("canEdit", defaults["canEdit"])),
            "canDelete": bool(raw_perms.get("canDelete", defaults["canDelete"])),
            "canExport": bool(raw_perms.get("canExport", defaults["canExport"])),
            "canImport": bool(raw_perms.get("canImport", defaults["canImport"])),
            "modules": {
                "search": bool(raw_modules.get("search", defaults["modules"]["search"])),
                "pricing": bool(raw_modules.get("pricing", defaults["modules"]["pricing"])),
                "analysis": bool(raw_modules.get("analysis", defaults["modules"]["analysis"])),
                "import": bool(raw_modules.get("import", defaults["modules"]["import"])),
                "reports": bool(raw_modules.get("reports", defaults["modules"]["reports"])),
                "savedSearches": bool(raw_modules.get("savedSearches", defaults["modules"]["savedSearches"])),
                "audit": bool(raw_modules.get("audit", defaults["modules"]["audit"])),
                "admin": bool(raw_modules.get("admin", defaults["modules"]["admin"])),
            },
        }

    return defaults


def has_app_permission(
    raw_perms: Any,
    permission: str,
    role: str = "user",
    is_superuser: bool = False,
) -> bool:
    """Check whether a user has the requested AppPermission string."""
    if is_superuser or str(role or "").strip().lower() in ("admin", "administrator"):
        return True

    if isinstance(raw_perms, list) and permission in raw_perms:
        return True

    perms = normalize_permissions(raw_perms, role)
    mods = perms.get("modules", {})

    mapping = {
        AppPermission.DASHBOARD_VIEW: bool(perms.get("canView")),
        AppPermission.QUOTATIONS_SEARCH: bool(perms.get("canView") and mods.get("search")),
        AppPermission.QUOTATIONS_VIEW_COMMERCIAL: bool(perms.get("canView")),
        AppPermission.QUOTATIONS_EDIT: bool(perms.get("canEdit") or perms.get("canCreate")),
        AppPermission.QUOTATIONS_ARCHIVE: bool(perms.get("canDelete")),
        AppPermission.DOCS_UPLOAD: bool(perms.get("canImport") or mods.get("import")),
        AppPermission.DOCS_REVIEW: bool(perms.get("canImport") or mods.get("import")),
        AppPermission.DOCS_APPROVE: bool(perms.get("canImport") or mods.get("import")),
        AppPermission.PRICING_VIEW: bool(mods.get("pricing")),
        AppPermission.PRICING_COMPARE: bool(mods.get("pricing")),
        AppPermission.SPECS_VIEW: bool(mods.get("analysis")),
        AppPermission.SPECS_EDIT: bool(perms.get("canEdit") and mods.get("analysis")),
        AppPermission.REPORTS_EXPORT: bool(perms.get("canExport") or mods.get("reports")),
        AppPermission.AUDIT_VIEW: bool(mods.get("audit")),
        AppPermission.USERS_VIEW: bool(mods.get("admin")),
        AppPermission.USERS_MANAGE: bool(mods.get("admin")),
        AppPermission.CUSTOM_FIELDS_MANAGE: bool(mods.get("admin")),
        AppPermission.SEARCH_CONFIG_MANAGE: bool(mods.get("admin")),
        AppPermission.BRANDING_MANAGE: bool(mods.get("admin")),
        AppPermission.SYSTEM_SETTINGS_MANAGE: bool(mods.get("admin")),
        AppPermission.BACKUPS_MANAGE: bool(mods.get("admin")),
    }
    return bool(mapping.get(permission, False))


ROLE_PRESETS = [
    {
        "id": "admin",
        "label": "System Administrator",
        "badge": "FULL ACCESS",
        "desc": "Full administrative access across all portal modules, lifecycle tools, and governance",
        "role": "admin",
        "perms": get_default_permissions("admin"),
    },
    {
        "id": "purchase",
        "label": "Purchase & Commercial Manager",
        "badge": "PROCUREMENT",
        "desc": "Can modify vendor prices, import vendor quotation PDFs, delete line items, and export data",
        "role": "purchase",
        "perms": get_default_permissions("purchase"),
    },
    {
        "id": "sales",
        "label": "Sales & Estimation Engineer",
        "badge": "ESTIMATION",
        "desc": "Can search quotations, apply customer discounts, build selection carts, and export proposals",
        "role": "sales",
        "perms": get_default_permissions("sales"),
    },
    {
        "id": "technical",
        "label": "Technical & Instrumentation Engineer",
        "badge": "ENGINEERING",
        "desc": "Can explore configurations and compare technical datasheets, without price editing or deletion",
        "role": "technical",
        "perms": get_default_permissions("technical"),
    },
    {
        "id": "viewer",
        "label": "Compliance Auditor / Read-Only",
        "badge": "AUDIT ONLY",
        "desc": "Read-only review of quotation data, audit trail, and compliance history",
        "role": "viewer",
        "perms": get_default_permissions("viewer"),
    },
]
