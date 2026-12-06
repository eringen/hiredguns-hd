PYTHON ?= python3

.PHONY: preview
preview:
	$(PYTHON) tools/serve.py
