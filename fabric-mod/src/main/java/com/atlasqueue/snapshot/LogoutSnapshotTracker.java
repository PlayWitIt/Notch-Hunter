package com.atlasqueue.snapshot;

import com.atlasqueue.config.AtlasConfig;
import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import net.minecraft.block.ShulkerBoxBlock;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.ClientPlayerEntity;
import net.minecraft.client.world.ClientWorld;
import net.minecraft.component.DataComponentTypes;
import net.minecraft.component.type.ContainerComponent;
import net.minecraft.entity.Entity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.mob.HostileEntity;
import net.minecraft.entity.mob.Monster;
import net.minecraft.entity.passive.PassiveEntity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.entity.player.PlayerInventory;
import net.minecraft.item.BlockItem;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class LogoutSnapshotTracker {
    private static final Logger LOGGER = LoggerFactory.getLogger("atlas_queue");
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static final Path SNAPSHOT_FILE = AtlasConfig.getConfigDir().resolve("last_logout.json");

    private static SnapshotData latest;

    public static class ActorEntry {
        public String name;
        public String kind;
        public float health;
        public float maxHealth;
        public int distance;
    }

    public static class SnapshotData {
        public long capturedAt;
        public String reason;
        public String dimension;
        public int x;
        public int y;
        public int z;
        public float playerHealth;
        public float playerMaxHealth;
        public int playerHunger;
        public int emptyShulkers;
        public int fullShulkers;
        public boolean hasEnderChest;
        public int applesCollected;
        public int rocketsRemaining;
        public List<ActorEntry> nearbyActors = new ArrayList<>();
    }

    public static SnapshotData getLatest() {
        if (latest == null && Files.exists(SNAPSHOT_FILE)) {
            try {
                String json = Files.readString(SNAPSHOT_FILE, StandardCharsets.UTF_8);
                latest = GSON.fromJson(json, SnapshotData.class);
            } catch (Exception e) {
                LOGGER.warn("Failed to load saved log-off snapshot.", e);
            }
        }
        return latest;
    }

    public static void captureNow(MinecraftClient client, String reason) {
        AtlasConfig cfg = AtlasConfig.get();
        if (!cfg.logoutCaptureEnabled || client == null) {
            return;
        }
        ClientPlayerEntity player = client.player;
        ClientWorld world = client.world;
        if (player == null || world == null) {
            return;
        }

        SnapshotData data = new SnapshotData();
        data.capturedAt = System.currentTimeMillis();
        data.reason = reason;
        String dimId = player.getEntityWorld().getRegistryKey().getValue().toString();
        data.dimension = "minecraft:the_nether".equals(dimId) ? "nether" : "overworld";
        data.x = (int) Math.round(player.getX());
        data.y = (int) Math.round(player.getY());
        data.z = (int) Math.round(player.getZ());
        data.playerHealth = Math.round(player.getHealth() * 10.0f) / 10.0f;
        data.playerMaxHealth = Math.round(player.getMaxHealth() * 10.0f) / 10.0f;
        data.playerHunger = player.getHungerManager().getFoodLevel();

        inspectInventory(player.getInventory(), cfg.shulkerSlotCapacity, data);

        double maxRadius = Math.max(8, cfg.logoutScanRadius);
        for (Entity entity : world.getEntities()) {
            if (entity == player || !entity.isAlive()) {
                continue;
            }
            float dist = entity.distanceTo(player);
            if (dist > maxRadius) {
                continue;
            }
            boolean isPlayer = entity instanceof PlayerEntity;
            if (isPlayer && !cfg.recordPlayers) {
                continue;
            }
            if (!isPlayer && !cfg.recordEntities) {
                continue;
            }
            if (!(entity instanceof LivingEntity living)) {
                continue;
            }

            ActorEntry entry = new ActorEntry();
            entry.name = entity.getName().getString();
            entry.kind = classifyKind(entity);
            entry.distance = Math.round(dist);
            if (cfg.recordHealthLevels) {
                entry.health = Math.round(living.getHealth() * 10.0f) / 10.0f;
                entry.maxHealth = Math.round(living.getMaxHealth() * 10.0f) / 10.0f;
            }
            data.nearbyActors.add(entry);
        }

        data.nearbyActors.sort(
                Comparator.comparingInt((ActorEntry a) -> kindRank(a.kind))
                        .thenComparingInt(a -> a.distance)
        );

        latest = data;
        save(data);
    }

    private static void inspectInventory(PlayerInventory inventory, int fullThreshold, SnapshotData data) {
        for (int i = 0; i < inventory.size(); i++) {
            ItemStack stack = inventory.getStack(i);
            if (stack.isEmpty()) {
                continue;
            }
            if (stack.isOf(Items.ENCHANTED_GOLDEN_APPLE)) {
                data.applesCollected += stack.getCount();
            } else if (stack.isOf(Items.ENDER_CHEST)) {
                data.hasEnderChest = true;
            } else if (stack.isOf(Items.FIREWORK_ROCKET)) {
                data.rocketsRemaining += stack.getCount();
            } else if (stack.getItem() instanceof BlockItem blockItem
                    && blockItem.getBlock() instanceof ShulkerBoxBlock) {
                ContainerComponent container = stack.get(DataComponentTypes.CONTAINER);
                int occupiedSlots = 0;
                if (container != null) {
                    for (ItemStack nested : container.iterateNonEmpty()) {
                        occupiedSlots++;
                        if (nested.isOf(Items.ENCHANTED_GOLDEN_APPLE)) {
                            data.applesCollected += nested.getCount();
                        }
                    }
                }
                if (occupiedSlots == 0) {
                    data.emptyShulkers++;
                } else if (occupiedSlots >= fullThreshold) {
                    data.fullShulkers++;
                }
            }
        }
    }

    private static String classifyKind(Entity entity) {
        if (entity instanceof PlayerEntity) {
            return "player";
        }
        if (entity instanceof HostileEntity || entity instanceof Monster) {
            return "hostile";
        }
        if (entity instanceof PassiveEntity) {
            return "passive";
        }
        return "neutral";
    }

    private static int kindRank(String kind) {
        return switch (kind) {
            case "player" -> 0;
            case "hostile" -> 1;
            case "neutral" -> 2;
            default -> 3;
        };
    }

    private static void save(SnapshotData data) {
        try {
            Files.createDirectories(AtlasConfig.getConfigDir());
            Files.writeString(SNAPSHOT_FILE, GSON.toJson(data), StandardCharsets.UTF_8);
        } catch (IOException e) {
            LOGGER.error("Failed to persist log-off snapshot.", e);
        }
    }
}
