/**
 * The town's slot entry (src/world/town/slots.tsx finds this file): `WishingTree({ slot, ring, board })` for layout
 * revision 2. The tree turns its front (arrival spot and carved board) towards the square's centre; the ritual's own
 * "Wishes from the town" board stands beside it (its spot from the tree's anchors, not the ground's older board point).
 */
import { activeGround } from '../../town/ground';
import { TownWishingTree } from '../squareTrees';

type Props = Parameters<typeof TownWishingTree>[0];
export function WishingTree(props: Omit<Props, 'centre'>) {
  return <TownWishingTree {...props} centre={activeGround().square.tree} />;
}
