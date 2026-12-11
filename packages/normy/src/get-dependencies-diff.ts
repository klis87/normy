export const getDependenciesDiff = (
  oldDependencies: ReadonlyArray<string>,
  newDependencies: ReadonlyArray<string>,
) => {
  // Sets, rather than searching each array for every element of the other,
  // which takes time quadratic in the number of dependencies
  const oldSet = new Set(oldDependencies);
  const newSet = new Set(newDependencies);
  return {
    addedDependencies: newDependencies.filter(
      newDependency => !oldSet.has(newDependency),
    ),
    removedDependencies: oldDependencies.filter(
      oldDependency => !newSet.has(oldDependency),
    ),
  };
};
