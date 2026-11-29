import { useEffect, useState } from "react";
import styled from "styled-components";
import { onSnapshot } from "firebase/firestore";
import { useAuthState } from "react-firebase-hooks/auth";
import { auth } from "../firebase";
import { ensureUserDocumentAtUid } from "../user-document";
import {
  SHOP_ITEMS,
  activeGlucoseFactor,
  formatRate,
  glucoseLabel,
  normalizeInventory,
  type GlucoseEffect,
  type GlucoseFactor,
  type Inventory,
  type ShopItemId,
  EMPTY_INVENTORY,
} from "../game/economy";
import { buyShopItem, drinkGlucose, drinkHeartItem, mixGlucose } from "../game/inventory";

const Cluster = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const IconButton = styled.button`
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 50%;
  background: #34495e;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 6px;
  position: relative;

  img {
    width: 22px;
    height: 22px;
    object-fit: contain;
  }

  &:hover {
    background: #3d566e;
  }
`;

const Badge = styled.span`
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: #1d9bf0;
  color: white;
  font-size: 10px;
  line-height: 16px;
  font-weight: 700;
`;

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  z-index: 12000;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 88px 16px 24px;
`;

const Panel = styled.div`
  width: min(640px, 100%);
  max-height: calc(100vh - 120px);
  overflow: auto;
  background: #1b1b1b;
  color: white;
  border: 1px solid #333;
  border-radius: 16px;
  padding: 18px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
`;

const Title = styled.h2`
  margin: 0;
  font-size: 20px;
`;

const CloseButton = styled.button`
  border: 0;
  background: transparent;
  color: #ddd;
  font-size: 22px;
  cursor: pointer;
`;

const Grid = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const Card = styled.div`
  display: grid;
  grid-template-columns: 56px 1fr auto;
  gap: 12px;
  align-items: center;
  background: #242424;
  border: 1px solid #333;
  border-radius: 12px;
  padding: 10px 12px;
`;

const Art = styled.img`
  width: 56px;
  height: 56px;
  object-fit: contain;
`;

const Name = styled.div`
  font-weight: 700;
`;

const Detail = styled.p`
  margin: 4px 0 0;
  color: #b5b5b5;
  font-size: 13px;
  line-height: 1.4;
`;

const Action = styled.button`
  border: 0;
  background: #1d9bf0;
  color: white;
  border-radius: 999px;
  padding: 8px 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;

  &:disabled {
    background: #3a3a3a;
    color: #888;
    cursor: not-allowed;
  }
`;

const Message = styled.p`
  min-height: 20px;
  margin: 0 0 10px;
  color: #ffb4a8;
  font-size: 13px;
`;

const Banner = styled.div`
  background: #143044;
  border: 1px solid #1d4e89;
  border-radius: 12px;
  padding: 10px 12px;
  margin-bottom: 12px;
  font-size: 14px;
`;

const Credit = styled.p`
  margin: 12px 0 0;
  color: #777;
  font-size: 11px;
`;

const ownedRows: {
  key: keyof Inventory;
  name: string;
  image: string;
  detail: string;
  factor?: GlucoseFactor;
  heart?: "apple" | "goldenApple";
}[] = [
  {
    key: "apple",
    name: "Apple",
    image: "/shop/apple.svg",
    detail: "Restores 1 heart.",
    heart: "apple",
  },
  {
    key: "goldenApple",
    name: "Golden Apple",
    image: "/shop/golden-apple.svg",
    detail: "Restores 3 hearts.",
    heart: "goldenApple",
  },
  {
    key: "streakFreeze",
    name: "Streak Freeze",
    image: "/shop/freeze.svg",
    detail: "Used automatically if a day is missed. It is not used by hand.",
  },
  {
    key: "glucose100",
    name: "100% Glucose",
    image: "/shop/glucose.svg",
    detail: `2.00× coins for 24 hours.`,
    factor: 1,
  },
  {
    key: "glucose50",
    name: "50% Glucose",
    image: "/shop/glucose.svg",
    detail: `${formatRate(2)} coins for 24 hours.`,
    factor: 2,
  },
  {
    key: "glucose25",
    name: "25% Glucose",
    image: "/shop/glucose.svg",
    detail: `${formatRate(4)} coins for 24 hours.`,
    factor: 4,
  },
  {
    key: "water",
    name: "Distilled Water",
    image: "/shop/water.svg",
    detail: "Mixes with 100% glucose. ×2 needs 1 bottle. ×4 needs 3 bottles.",
  },
];

export default function CoinShop() {
  const [user] = useAuthState(auth);
  const [open, setOpen] = useState<"shop" | "bag" | null>(null);
  const [inventory, setInventory] = useState<Inventory>(EMPTY_INVENTORY);
  const [coins, setCoins] = useState(0);
  const [hearts, setHearts] = useState(5);
  const [effect, setEffect] = useState<GlucoseEffect | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;

    let unsubscribe = () => {};
    let cancelled = false;

    ensureUserDocumentAtUid(user.uid).then((ref) => {
      if (cancelled || !ref) return;
      unsubscribe = onSnapshot(ref, (next) => {
        const data = next.data();
        setInventory(normalizeInventory(data?.inventory));
        setCoins(typeof data?.coins === "number" ? data.coins : 0);
        setHearts(typeof data?.hearts === "number" ? data.hearts : 5);
        setEffect(data?.glucoseEffect ?? null);
      });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [user]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    if (!user) {
      setMessage("Sign in to use the shop.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await action();
      setMessage(success);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const totalItems = Object.values(inventory).reduce((sum, count) => sum + count, 0);
  const factor = activeGlucoseFactor(effect);
  const heartsFull = hearts >= 5;
  const canDiluteGlucose = inventory.glucose100 > 0 && inventory.water > 0;

  return (
    <>
      <Cluster>
        <IconButton title="Coin shop" onClick={() => { setMessage(""); setOpen("shop"); }}>
          <img src="/shop/shop.svg" alt="" />
        </IconButton>
        <IconButton title="Items" onClick={() => { setMessage(""); setOpen("bag"); }}>
          <img src="/shop/bag.svg" alt="" />
          {totalItems > 0 && <Badge>{totalItems}</Badge>}
        </IconButton>
      </Cluster>

      {open && (
        <Overlay onClick={() => setOpen(null)}>
          <Panel onClick={(event) => event.stopPropagation()}>
            <Header>
              <Title>{open === "shop" ? "Coin shop" : "Items"}</Title>
              <CloseButton onClick={() => setOpen(null)} aria-label="Close">
                ×
              </CloseButton>
            </Header>
            <Message>{message}</Message>

            {open === "shop" ? (
              <Grid>
                {SHOP_ITEMS.map((item) => (
                  <Card key={item.id}>
                    <Art src={item.image} alt="" />
                    <div>
                      <Name>
                        {item.name} · {item.price} {item.price === 1 ? "coin" : "coins"}
                      </Name>
                      <Detail>{item.description}</Detail>
                    </div>
                    <Action
                      disabled={busy || coins < item.price}
                      onClick={() =>
                        run(
                          () => buyShopItem(user!.uid, item.id as ShopItemId),
                          `Bought ${item.name}.`
                        )
                      }
                    >
                      Buy
                    </Action>
                  </Card>
                ))}
              </Grid>
            ) : (
              <>
                {factor && effect && (
                  <Banner>
                    {glucoseLabel(factor)} is active ({formatRate(factor)} coins) until{" "}
                    {new Date(effect.expiresAt).toLocaleString()}.
                  </Banner>
                )}
                {totalItems === 0 ? (
                  <Detail>Your bag is empty.</Detail>
                ) : (
                  <Grid>
                    {ownedRows
                      .filter((row) => inventory[row.key] > 0)
                      .map((row) => (
                        <Card key={row.key}>
                          <Art src={row.image} alt="" />
                          <div>
                            <Name>
                              {row.name} × {inventory[row.key]}
                            </Name>
                            <Detail>{row.detail}</Detail>
                          </div>
                          {row.heart ? (
                            <Action
                              disabled={busy || heartsFull}
                              onClick={() =>
                                run(
                                  () => drinkHeartItem(user!.uid, row.heart!),
                                  heartsFull ? "Hearts are already full." : `Used ${row.name}.`
                                )
                              }
                            >
                              {heartsFull ? "Full" : "Use"}
                            </Action>
                          ) : row.factor ? (
                            <Action
                              disabled={busy}
                              onClick={() =>
                                run(
                                  () => drinkGlucose(user!.uid, row.factor!),
                                  `Drank ${row.name}. Coin rewards are ${formatRate(row.factor!)} for 24 hours.`
                                )
                              }
                            >
                              Use
                            </Action>
                          ) : null}
                        </Card>
                      ))}
                  </Grid>
                )}
                {canDiluteGlucose && (
                  <>
                    <Detail style={{ marginTop: 14 }}>
                      Dilute one 100% bottle. ×2 uses 1 water and makes 2 bottles of 50% glucose.
                      ×4 uses 3 water and makes 4 bottles of 25% glucose. A bottle diluted N times
                      pays 2^(1/N) coins, and a fractional coin rounds up with that chance.
                    </Detail>
                    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                      <Action
                        disabled={busy || inventory.water < 1}
                        onClick={() => run(() => mixGlucose(user!.uid, 2), "Mixed 2 bottles of 50% glucose.")}
                      >
                        Dilute ×2
                      </Action>
                      <Action
                        disabled={busy || inventory.water < 3}
                        onClick={() => run(() => mixGlucose(user!.uid, 4), "Mixed 4 bottles of 25% glucose.")}
                      >
                        Dilute ×4
                      </Action>
                    </div>
                  </>
                )}
              </>
            )}
            <Credit>Item icons from game-icons.net, CC BY 3.0.</Credit>
          </Panel>
        </Overlay>
      )}
    </>
  );
}
