export function Ground() {
  const path = '#b7a594';
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[500, 500]} />
        <meshStandardMaterial color="#e9e7f0" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[16, 48]} />
        <meshStandardMaterial color="#c9b8a6" />
      </mesh>
      {[
        [0, 32, 7, 32, 0], [0, -12, 5, 24, 0], [-21, 1, 30, 4, 0], [21, 1, 30, 4, 0],
        [-17, 28, 4, 26, 0], [17, 28, 4, 26, 0], [25, -9, 4, 18, 0], [-26, -18, 3.5, 36, 0],
        [32, -28, 2.5, 22, 0], [2, -60, 50, 2.5, 0],
      ].map(([x, z, w, l], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.03, z]}>
          <planeGeometry args={[w, l]} />
          <meshStandardMaterial color={path} />
        </mesh>
      ))}
    </>
  );
}
