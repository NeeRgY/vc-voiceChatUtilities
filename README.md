# VoiceChatUtilities

Allows you to perform multiple actions on an entire channel (move, mute, disconnect, etc.)

This is a maintained fork of [D3SOX/vc-voiceChatUtilities](https://github.com/D3SOX/vc-voiceChatUtilities).

![Screenshot](https://user-images.githubusercontent.com/60252259/224880206-9f923f0c-9939-4e1b-81ad-70167f0ee6d4.png)

## Changes in this fork

- Fixed the rate limit settings: actions are now sent one after another, with a pause after each group
- A failed action no longer stops the remaining ones
- Only shows the actions you have permission for
- Asks for confirmation before disconnecting or moving everyone (can be turned off per action)
- Shows how many actions succeeded or failed (can be turned off)
- New "Move all to my channel" action
- The plugin follows the Discord client language (English, German, French, Spanish, Portuguese, Italian, Polish, Russian, Turkish), or use the one you pick in the settings

# Installation

If you don't know how to install userplugins in the first place please see the manual [Vencord installation guide](https://docs.vencord.dev/installing/) and [Vencord Custom Plugin installation](https://docs.vencord.dev/installing/custom-plugins/)

> [!TIP]
> There's also [this video by Syncxv](https://youtu.be/8wexjSo8fNw) which shows how to install a userplugin on Windows.
> Just be sure to replace the `git clone` command with the URL from the plugin you like

Clone the repository inside your Vencord `src/userplugins` folder (create the `userplugins` folder if it doesn't exist)
```bash
cd Vencord/src/userplugins
git clone https://github.com/NeeRgY/vc-voiceChatUtilities
pnpm build
````
