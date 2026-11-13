/**
 * What you can do after each curated track, in three short lines for its card. Written from the track's own
 * summary (its "You will be able to" sentence and its contents), so each line stays true to the track. A track
 * with no lines here shows none until someone writes them.
 */
export const TRACK_OUTCOMES: Readonly<Record<string, readonly [string, string, string]>> = {
	interp: ["Build a scanner and a parser", "Write a tree-walking interpreter in Java", "Compile to bytecode for a virtual machine in C"],
	networks: ["Explain how packets are routed", "Follow how transport and congestion control work", "See why security protocols are designed as they are"],
	dbsys: ["Explain storage, indexing and query execution", "Reason about concurrency control and recovery", "Weigh the cost of a database design"],
	distsys: ["Read the classic papers on replication and consensus", "Explain transactions and fault tolerance", "Judge the designs those papers describe"],
	ostep: ["Reason about scheduling and paging", "Get locking and threads right", "Weigh file system and crash-recovery designs"],
	sre: ["Set service level objectives", "Design monitoring and alerting", "Spot the causes of overload and cascading failure"],
	fcla: ["Solve linear systems", "Work with vector spaces, bases and dimension", "Prove results on eigenvalues and diagonalization"],
	algebra: ["Prove the main theorems on groups", "Work with rings and fields", "Follow the road from Lagrange and Sylow to Galois theory"],
	probability: ["Work with distributions and expected value", "Use the limit theorems", "Analyse Markov chains and Poisson processes"],
	analysis: ["Write epsilon-delta arguments", "Use compactness in metric spaces", "Prove the standard theorems of one-variable analysis"],
	d2l: ["Follow the maths behind deep learning", "Run each idea as PyTorch code", "Go from linear regression to transformers"],
	dlpapers: ["Read a modern deep learning paper", "Say which earlier idea each part rests on", "Reimplement a paper's core method"],
	inference: ["Explain where inference time and memory go", "Choose between batching, paged caches and fast attention", "Weigh quantisation and speculative decoding"],
	rl: ["Derive the policy gradient", "Explain DQN, PPO, TD3 and SAC", "Read the landmark papers on planning and exploration"],
	algos: ["Solve problems on arrays, strings and trees", "Work through graphs and dynamic programming", "Get hints, not answers, when you are stuck"],
	algorithms: ["Design with recursion and dynamic programming", "Work with graphs and flows", "Show that a problem is NP-hard"],
	ctfp: ["Read categorical definitions", "Use them to explain familiar code", "Follow the path to adjunctions, Yoneda and monads"],
	crypto: ["State a security definition", "Prove a scheme meets it by reduction", "Explain how encryption, hashing and signatures are built"],
	lf: ["Write functional programs in Rocq", "Prove properties of them", "Reason about a small imperative language"],
	sicp: ["Write programs in Scheme", "Reason about how a program evaluates", "Build an evaluator and a register-machine compiler"],
	js: ["Write real programs with functions, data and objects", "Hunt down bugs", "Build web pages and a small server"],
	econ: ["Explain growth, incentives and bargaining", "Use simple models of firms and markets", "Understand how inequality works"],
};
