"""Inspect the supplied G2 transcript offline. Never execute embedded code."""
import hashlib
import json
import sys
from pathlib import Path


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify(text):
    marker = text.rfind("\n{\n")
    require(marker >= 0, "Expected trailing transfer object")
    transfer = json.loads(text[marker:])
    require(transfer["schema"] == "mmhb-g2-code-review-transfer/v1", "Unknown transfer schema")
    members = {}
    for entry in transfer["files"]:
        name = entry["member"]
        raw = entry["utf8_content"].encode("utf-8")
        require(name not in members, f"Duplicate member: {name}")
        require(len(raw) == entry["bytes"], f"Length mismatch: {name}")
        require(hashlib.sha256(raw).hexdigest() == entry["sha256"], f"Digest mismatch: {name}")
        members[name] = entry
    require(len(members) == 32, "Unexpected member count for this transfer")
    for label, count in (("source", 417), ("package", 953)):
        member = members[f"evidence/{label}-current.manifest.json"]
        manifest = json.loads(member["utf8_content"])
        inventory = {row["path"]: row for row in manifest["files"]}
        require(len(inventory) == len(manifest["files"]) == manifest["file_count"] == count,
                f"Unexpected {label} inventory")
        if label == "source":
            selected = transfer["selected_source_files_rechecked"]
            require(len(set(selected)) == len(selected) == 16, "Unexpected source selection")
            for path in selected:
                file = members[f"candidate/{path}"]
                require(all(file[key] == inventory[path][key] for key in ("bytes", "sha256")),
                        f"Source manifest mismatch: {path}")
        else:
            require(inventory["server.mjs"]["sha256"] == transfer["server_file_sha256_as_recorded"],
                    "Server manifest reference mismatch")
    return {"verified_embedded_members": len(members), "source_manifest_matches": len(selected),
            "whole_tree_bytes_verified": False, "application_tests_executed": 0}


if __name__ == "__main__":
    print(json.dumps(verify(Path(sys.argv[1]).read_text(encoding="utf-8")), indent=2))
