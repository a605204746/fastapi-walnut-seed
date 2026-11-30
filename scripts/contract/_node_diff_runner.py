"""临时诊断 runner：把 diff 脚本的 go 侧 Redis 前缀指到 walnut-seed-node（不修改共享脚本）。"""
import importlib
import sys
import types

target = sys.argv[1]
sys.argv = [target + ".py"] + sys.argv[2:]

import diff_system as ds

ds.REDIS_PREFIX["go"] = "walnut-seed-node"

if target == "diff_p0_fixes":
    with open("diff_p0_fixes.py", encoding="utf-8") as f:
        src = f.read()
    src = src.replace('("go", "walnut-seed-go")', '("go", "walnut-seed-node")')
    mod = types.ModuleType("diff_p0_fixes")
    mod.__file__ = "diff_p0_fixes.py"
    sys.modules["diff_p0_fixes"] = mod
    exec(compile(src, "diff_p0_fixes.py", "exec"), mod.__dict__)
    mod.main()
else:
    mod = importlib.import_module(target)
    if hasattr(mod, "REDIS_PREFIX"):
        mod.REDIS_PREFIX["go"] = "walnut-seed-node"
    mod.main()