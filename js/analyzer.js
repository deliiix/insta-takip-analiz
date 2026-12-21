/**
 * İki anlık görüntü (snapshot) arasındaki farkları ve 5 temel listeyi hesaplar.
 */

export function analyzeRelationships({ followers = [], following = [], knownUnfollowers = [] }) {
  const followerKeys = new Set(followers.map((u) => u.username.toLowerCase()));
  const followingKeys = new Set(following.map((u) => u.username.toLowerCase()));

  // Benim takip edip beni takip etmeyenler
  const notFollowingBack = following.filter(
    (u) => !followerKeys.has(u.username.toLowerCase())
  );

  // Beni takip edip benim takip etmediklerim
  const fans = followers.filter(
    (u) => !followingKeys.has(u.username.toLowerCase())
  );

  // Takipten çıkanlardan hala geri takip etmeyenler
  const unfollowers = knownUnfollowers.filter(
    (u) => !followerKeys.has(u.username.toLowerCase())
  );

  return {
    followers,
    following,
    unfollowers,
    notFollowingBack,
    fans,
  };
}

export function diffSnapshots(prevFollowers = [], nextFollowers = []) {
  const prevMap = new Map(prevFollowers.map((u) => [u.username.toLowerCase(), u]));
  const nextMap = new Map(nextFollowers.map((u) => [u.username.toLowerCase(), u]));

  const newFollowers = [];
  const lostFollowers = [];

  for (const [key, user] of nextMap.entries()) {
    if (!prevMap.has(key)) {
      newFollowers.push(user);
    }
  }

  for (const [key, user] of prevMap.entries()) {
    if (!nextMap.has(key)) {
      lostFollowers.push({
        ...user,
        unfollowedAt: Date.now(),
      });
    }
  }

  return { newFollowers, lostFollowers };
}
