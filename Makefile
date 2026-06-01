UUID = focus-matrix@alexandrevarga.github.io
INSTALL_DIR = ~/.local/share/gnome-shell/extensions/$(UUID)

all: install

install:
	@echo "📦 Installing $(UUID)..."
	rm -rf $(INSTALL_DIR)
	mkdir -p $(INSTALL_DIR)
	cp metadata.json extension.js $(INSTALL_DIR)/
	@echo "✅ Installed! Para testar no Wayland, faça Log Out e Log In."
	@echo "Depois ative com: make enable"

enable:
	gnome-extensions enable $(UUID)
	@echo "🔥 Extensão ativada!"

disable:
	gnome-extensions disable $(UUID)
	@echo "💤 Extensão desativada."

clean:
	rm -rf $(INSTALL_DIR)
