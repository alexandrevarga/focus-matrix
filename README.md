# Focus Matrix (GNOME Extension)

Focus Matrix is a modern, purely declarative GNOME Shell extension that unites Window Routing (Auto-Move) and Keyboard Mastery (Run-or-Raise) through a single JSON configuration file.

## Features

- **Event-Driven Auto-Move:** Hooks directly into GNOME's `Shell.App` window events to instantly teleport windows to their designated workspaces upon creation. Zero polling, zero delays.
- **Native Run-or-Raise:** Hijacks global keybindings at the Mutter compositor level to intelligently focus an app if it's running, or launch it if it's closed.
- **Single Source of Truth:** Manage your apps, shortcuts, and target workspaces from a single `~/.config/focus-matrix/config.json` file. No more fragile `dconf` dumps or GNOME Custom Shortcuts conflicts.

## Installation

```bash
make install
```
Then log out and log back in (Wayland) or restart GNOME Shell (X11).

## Configuration

Create `~/.config/focus-matrix/config.json`:

```json
{
  "rules": [
    {
      "app_id": "com.mitchellh.ghostty.desktop",
      "workspace": 1,
      "keybind": "<Super>Return"
    },
    {
      "app_id": "code-insiders.desktop",
      "workspace": 2,
      "keybind": "<Super>c"
    }
  ]
}
```

## Architecture Notes
Focus Matrix is built on `Shell.AppSystem` and `Meta.Display`, providing robust decoupling from GNOME Dash or UI elements. It safely falls back with GNOME notifications if a shortcut collision occurs.
