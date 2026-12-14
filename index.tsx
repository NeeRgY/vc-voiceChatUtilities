/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { definePluginSettings } from "@api/Settings";
import { GithubButton } from "@components/settings/tabs/plugins/PluginModalButtons";
import { Logger } from "@utils/Logger";
import { sleep } from "@utils/misc";
import definePlugin, { makeRange, OptionType } from "@utils/types";
import type { Channel } from "@vencord/discord-types";
import { Alerts, ChannelStore, GuildChannelStore, Menu, PermissionsBits, PermissionStore, React, RestAPI, SelectedChannelStore, showToast, UserStore, VoiceStateStore } from "@webpack/common";

import { languages, t } from "./translations";

const logger = new Logger("VoiceChatUtilities");

async function runSequential(actions: (() => Promise<unknown>)[]) {
    const { waitAfter, waitSeconds } = settings.store;
    let failed = 0;

    for (let i = 0; i < actions.length; i++) {
        if (i > 0 && i % waitAfter === 0) await sleep(waitSeconds * 1000);

        // one failed request (e.g. missing permissions for that member) must not stop the others
        try {
            await actions[i]();
        } catch (error) {
            failed++;
            logger.error("Action failed", error);
        }
    }

    if (settings.store.showResult) {
        showToast({
            text: t("result", { success: actions.length - failed, failed }),
            variant: failed ? "critical" : "success"
        });
    }
}

/** Ids of the users in a voice channel, without yourself unless includeSelf is set */
function getUserIds(channel: Channel, includeSelf = false): string[] {
    const myId = UserStore.getCurrentUser().id;

    return Object.keys(VoiceStateStore.getVoiceStatesForChannel(channel.id))
        .filter(userId => includeSelf || userId !== myId);
}

function sendPatch(channel: Channel, body: Record<string, any>, includeSelf = false) {
    const actions = getUserIds(channel, includeSelf).map(userId => () => RestAPI.patch({
        url: `/guilds/${channel.guild_id}/members/${userId}`,
        body: body
    }));

    if (actions.length) runSequential(actions);
}

/** Asks before running the action, unless ask is false */
function confirmAction(ask: boolean, title: string, body: string, action: () => void) {
    if (!ask) return action();

    Alerts.show({
        title,
        body,
        confirmText: t("confirm"),
        cancelText: t("cancel"),
        onConfirm: action
    });
}

function disconnectAll(channel: Channel) {
    const count = getUserIds(channel).length;
    if (!count) return;

    confirmAction(
        settings.store.confirmDisconnectAll,
        t("disconnectAll"),
        t("confirmDisconnect", { count }),
        () => sendPatch(channel, { channel_id: null })
    );
}

function moveAll(source: Channel, target: Channel, ask: boolean, title: string) {
    const count = getUserIds(source, true).length;
    if (!count) return;

    confirmAction(
        ask,
        title,
        t("confirmMove", { count, channel: target.name }),
        () => sendPatch(source, { channel_id: target.id }, true)
    );
}

interface VoiceChannelContextProps {
    channel: Channel;
}

const VoiceChannelContext: NavContextMenuPatchCallback = (children, { channel }: VoiceChannelContextProps) => {
    // only for voice and stage channels
    if (!channel || (channel.type !== 2 && channel.type !== 13)) return;
    if (getUserIds(channel, true).length === 0) return;

    const canMove = PermissionStore.can(PermissionsBits.MOVE_MEMBERS, channel);
    const canMute = PermissionStore.can(PermissionsBits.MUTE_MEMBERS, channel);
    const canDeafen = PermissionStore.can(PermissionsBits.DEAFEN_MEMBERS, channel);
    if (!canMove && !canMute && !canDeafen) return;

    const guildChannels: { VOCAL: { channel: Channel, comparator: number }[] } = GuildChannelStore.getChannels(channel.guild_id);
    // Discord only allows moving members into channels you can connect to yourself
    const moveTargets = guildChannels.VOCAL.map(({ channel }) => channel)
        .filter(target => target.id !== channel.id && PermissionStore.can(PermissionsBits.CONNECT, target));

    const myChannelId = SelectedChannelStore.getVoiceChannelId();
    const myChannel = moveTargets.find(target => target.id === myChannelId && ChannelStore.getChannel(myChannelId)?.guild_id === channel.guild_id);

    children.splice(
        -1,
        0,
        <Menu.MenuItem
            label={t("voiceTools")}
            key="voice-tools"
            id="voice-tools"
        >
            {canMove && (
                <Menu.MenuItem
                    key="voice-tools-disconnect-all"
                    id="voice-tools-disconnect-all"
                    label={t("disconnectAll")}
                    action={() => disconnectAll(channel)}
                />
            )}

            {canMute && (
                <Menu.MenuItem
                    key="voice-tools-mute-all"
                    id="voice-tools-mute-all"
                    label={t("muteAll")}
                    action={() => sendPatch(channel, {
                        mute: true,
                    })}
                />
            )}

            {canMute && (
                <Menu.MenuItem
                    key="voice-tools-unmute-all"
                    id="voice-tools-unmute-all"
                    label={t("unmuteAll")}
                    action={() => sendPatch(channel, {
                        mute: false,
                    })}
                />
            )}

            {canDeafen && (
                <Menu.MenuItem
                    key="voice-tools-deafen-all"
                    id="voice-tools-deafen-all"
                    label={t("deafenAll")}
                    action={() => sendPatch(channel, {
                        deaf: true,
                    })}
                />
            )}

            {canDeafen && (
                <Menu.MenuItem
                    key="voice-tools-undeafen-all"
                    id="voice-tools-undeafen-all"
                    label={t("undeafenAll")}
                    action={() => sendPatch(channel, {
                        deaf: false,
                    })}
                />
            )}

            {canMove && myChannel && (
                <Menu.MenuItem
                    key="voice-tools-move-here"
                    id="voice-tools-move-here"
                    label={t("moveHere")}
                    action={() => moveAll(channel, myChannel, settings.store.confirmMoveHere, t("moveHere"))}
                />
            )}

            {canMove && moveTargets.length > 0 && (
                <Menu.MenuItem
                    label={t("moveAll")}
                    key="voice-tools-move-all"
                    id="voice-tools-move-all"
                >
                    {moveTargets.map(target => (
                        <Menu.MenuItem
                            key={target.id}
                            id={target.id}
                            label={target.name}
                            action={() => moveAll(channel, target, settings.store.confirmMoveAll, t("moveAll"))}
                        />
                    ))}
                </Menu.MenuItem>
            )}
        </Menu.MenuItem>
    );
};

const settings = definePluginSettings({
    language: {
        type: OptionType.SELECT,
        get displayName() { return t("languageName"); },
        get description() { return t("languageDescription"); },
        options: [
            { get label() { return t("languageAuto"); }, value: "auto", default: true },
            ...languages
        ]
    },
    confirmDisconnectAll: {
        type: OptionType.BOOLEAN,
        get displayName() { return t("confirmForName", { action: t("disconnectAll") }); },
        get description() { return t("confirmForDescription"); },
        default: true,
    },
    confirmMoveAll: {
        type: OptionType.BOOLEAN,
        get displayName() { return t("confirmForName", { action: t("moveAll") }); },
        get description() { return t("confirmForDescription"); },
        default: true,
    },
    confirmMoveHere: {
        type: OptionType.BOOLEAN,
        get displayName() { return t("confirmForName", { action: t("moveHere") }); },
        get description() { return t("confirmForDescription"); },
        default: true,
    },
    showResult: {
        type: OptionType.BOOLEAN,
        get displayName() { return t("showResultName"); },
        get description() { return t("showResultDescription"); },
        default: true,
    },
    waitAfter: {
        type: OptionType.SLIDER,
        get displayName() { return t("waitAfterName"); },
        get description() { return t("waitAfterDescription"); },
        default: 5,
        markers: makeRange(1, 20),
    },
    waitSeconds: {
        type: OptionType.SLIDER,
        get displayName() { return t("waitSecondsName"); },
        get description() { return t("waitSecondsDescription"); },
        default: 2,
        markers: makeRange(1, 10, .5),
    }
});

export default definePlugin({
    name: "VoiceChatUtilities",
    get description() { return t("pluginDescription"); },
    authors: [{ name: "NeRgY", id: 173898920240349184n }],

    settings,

    // Vencord only shows its own source button for built-in plugins
    settingsAboutComponent: () => (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <GithubButton text="GitHub" href="https://github.com/NeeRgY/vc-voiceChatUtilities" />
        </div>
    ),

    contextMenus: {
        "channel-context": VoiceChannelContext
    },
});


