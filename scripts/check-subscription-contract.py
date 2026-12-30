"""Check exported demo invoices against a local, reviewed SAAS-Standards checkout."""
import argparse
import json
from pathlib import Path
import re

import yaml
from jsonschema import Draft202012Validator, FormatChecker


def check(condition, message):
    if not condition:
        raise ValueError(message)


def contract(root):
    chapter = root / "GenX-SaaS-Architecture/Saas/43-API-Contracts-and-End-to-End-Testing.md"
    yaml_block, = re.findall(r"^```yaml\n([\s\S]*?)^```", chapter.read_text(encoding="utf-8"), re.M)
    api = yaml.safe_load(yaml_block)
    check(api["info"]["version"] == "3.1.0", "Review a changed API before adopting it")
    formats = FormatChecker()
    check(not formats.conforms("missing-time", "date-time"), "Missing date-time checker")
    schema = {"components": api["components"], "$ref": "#/components/schemas/Invoice"}
    return Draft202012Validator(schema, format_checker=formats), api["components"]["schemas"]


def validate(path, validator, schemas):
    data = json.loads(path.read_text(encoding="utf-8"))
    validator.validate(data)
    check(set(data) <= set(schemas["Invoice"]["properties"]), "Unreviewed invoice fields")
    for line in data["lines"]:
        check(set(line) <= set(schemas["Line"]["properties"]), "Unreviewed line fields")
        check(line["productId"] == "tread", "Wrong product")
        check(line["netMinor"] + line["taxMinor"] == line["grossMinor"], "Line mismatch")
    check(data["groupId"] == "HMTP-G1" and data["currency"] == "LKR", "Wrong group or currency")
    check(data["totalMinor"] == sum(line["grossMinor"] for line in data["lines"]), "Total mismatch")
    due = data["totalMinor"] - data["appliedMinor"] + data["debitMinor"] - data["creditMinor"]
    check(due == data["outstandingMinor"], "Outstanding mismatch")
    available = max(0, due - data["disputedMinor"] - data["reservedMinor"] - data["exposureMinor"])
    if data["collectionBlock"] == "UNKNOWN_ATTEMPT":
        available = 0
    check(data["availableMinor"] == available, "Incorrect electronic payment limit")
    print(path.name, "matches the Revision 9 Invoice contract and HMTP balance checks")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("standards", type=Path, help="SAAS-Standards repository root")
    parser.add_argument("invoices", type=Path, nargs="+")
    args = parser.parse_args()
    rules = contract(args.standards)
    for invoice in args.invoices:
        validate(invoice, *rules)
